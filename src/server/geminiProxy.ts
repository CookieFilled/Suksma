import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type FunctionDeclaration,
  type GenerateContentResponse,
  type Part,
  type ToolConfig,
} from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-4-hydrogen';

export const ALLOWED_GEMINI_MODELS = new Set<string>([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

export interface OpenAIToolCall {
  index?: number;
  id?: string;
  type?: 'function';
  function: {
    name: string;
    arguments?: string;
  };
  extra_content?: {
    google?: {
      thought_signature?: string;
    };
  };
}

export interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null | Array<{ type?: string; text?: string }>;
  name?: string;
  tool_call_id?: string;
  tool_calls?: OpenAIToolCall[];
}

export interface OpenAIToolDefinition {
  type?: 'function';
  function?: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

export interface OpenAIChatRequestBody {
  model?: string;
  messages: OpenAIChatMessage[];
  stream?: boolean;
  max_tokens?: number;
  tools?: OpenAIToolDefinition[];
  tool_choice?:
    | 'auto'
    | 'none'
    | 'required'
    | { type?: 'function'; function?: { name?: string } };
}

export interface MappedGeminiRequest {
  model: string;
  contents: Content[];
  systemInstruction?: string;
  maxOutputTokens?: number;
  tools?: Array<{ functionDeclarations: FunctionDeclaration[] }>;
  toolConfig?: ToolConfig;
}

function extractTextContent(content: OpenAIChatMessage['content']): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function safeJsonParse(raw: string | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}

function parseToolResponsePayload(content: OpenAIChatMessage['content']): Record<string, unknown> {
  const text = extractTextContent(content).trim();
  if (!text) return { result: 'ok' };
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { result: parsed };
  } catch {
    return { result: text };
  }
}

function sanitizeJsonSchema(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return { type: 'object', properties: {} };
  }
  return JSON.parse(JSON.stringify(schema)) as Record<string, unknown>;
}

function pushMergedContent(contents: Content[], role: 'user' | 'model', parts: Part[]): void {
  if (parts.length === 0) return;
  const prev = contents[contents.length - 1];
  if (prev && prev.role === role && Array.isArray(prev.parts)) {
    prev.parts.push(...parts);
    return;
  }
  contents.push({ role, parts });
}

export function buildGeminiRequestFromOpenAI(body: OpenAIChatRequestBody): MappedGeminiRequest {
  const requested = typeof body.model === 'string' ? body.model.trim() : '';
  const model = ALLOWED_GEMINI_MODELS.has(requested) ? requested : DEFAULT_GEMINI_MODEL;

  const systemParts: string[] = [];
  const contents: Content[] = [];

  for (const msg of body.messages || []) {
    if (!msg || !msg.role) continue;

    if (msg.role === 'system') {
      const sysText = extractTextContent(msg.content).trim();
      if (sysText) systemParts.push(sysText);
      continue;
    }

    if (msg.role === 'user') {
      const text = extractTextContent(msg.content);
      pushMergedContent(contents, 'user', [{ text: text || ' ' }]);
      continue;
    }

    if (msg.role === 'assistant') {
      const parts: Part[] = [];
      const text = extractTextContent(msg.content);
      if (text) {
        parts.push({ text });
      }
      if (Array.isArray(msg.tool_calls)) {
        for (const tc of msg.tool_calls) {
          const fnName = tc?.function?.name;
          if (!fnName) continue;
          const part: Part = {
            functionCall: {
              id: tc.id,
              name: fnName,
              args: safeJsonParse(tc.function.arguments),
            },
          };
          const sig = tc.extra_content?.google?.thought_signature;
          if (sig) {
            part.thoughtSignature = sig;
          }
          parts.push(part);
        }
      }
      pushMergedContent(contents, 'model', parts);
      continue;
    }

    if (msg.role === 'tool') {
      const fnName = msg.name || 'tool';
      const part: Part = {
        functionResponse: {
          id: msg.tool_call_id,
          name: fnName,
          response: parseToolResponsePayload(msg.content),
        },
      };
      pushMergedContent(contents, 'user', [part]);
    }
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
  }

  let tools: MappedGeminiRequest['tools'];
  if (Array.isArray(body.tools) && body.tools.length > 0) {
    const declarations: FunctionDeclaration[] = [];
    for (const entry of body.tools) {
      const fn = entry?.function;
      if (!fn?.name) continue;
      declarations.push({
        name: fn.name,
        description: fn.description || fn.name,
        parametersJsonSchema: sanitizeJsonSchema(fn.parameters),
      });
    }
    if (declarations.length > 0) {
      tools = [{ functionDeclarations: declarations }];
    }
  }

  let toolConfig: ToolConfig | undefined;
  if (tools && body.tool_choice) {
    if (body.tool_choice === 'none') {
      toolConfig = { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } };
    } else if (body.tool_choice === 'required') {
      toolConfig = { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } };
    } else if (typeof body.tool_choice === 'object' && body.tool_choice.function?.name) {
      toolConfig = {
        functionCallingConfig: {
          mode: FunctionCallingConfigMode.ANY,
          allowedFunctionNames: [body.tool_choice.function.name],
        },
      };
    }
  }

  const rawMaxTokens = Number(body.max_tokens);
  const maxOutputTokens =
    Number.isFinite(rawMaxTokens) && rawMaxTokens > 0
      ? Math.min(Math.floor(rawMaxTokens), 2048)
      : 2048;

  return {
    model,
    contents,
    maxOutputTokens,
    ...(systemParts.length > 0 ? { systemInstruction: systemParts.join('\n\n') } : {}),
    ...(tools ? { tools } : {}),
    ...(toolConfig ? { toolConfig } : {}),
  };
}

export interface ExtractedPartsDelta {
  contentText: string;
  toolCalls: OpenAIToolCall[];
  nextToolIndex: number;
  nextCallCounter: number;
}

export function extractOpenAIDeltaFromParts(
  parts: Part[] | undefined,
  toolIndexStart = 0,
  callCounterStart = 1
): ExtractedPartsDelta {
  let contentText = '';
  const toolCalls: OpenAIToolCall[] = [];
  let nextToolIndex = toolIndexStart;
  let nextCallCounter = callCounterStart;

  for (const part of parts || []) {
    if (!part) continue;
    // Skip internal thinking blocks; emit only user-facing text
    if (typeof part.text === 'string' && part.text.length > 0 && !part.thought) {
      contentText += part.text;
    }
    if (part.functionCall?.name) {
      const id = part.functionCall.id || `call_gemini_${nextCallCounter}`;
      nextCallCounter += 1;
      const tc: OpenAIToolCall = {
        index: nextToolIndex,
        id,
        type: 'function',
        function: {
          name: part.functionCall.name,
          arguments: JSON.stringify(part.functionCall.args ?? {}),
        },
      };
      if (part.thoughtSignature) {
        tc.extra_content = {
          google: { thought_signature: part.thoughtSignature },
        };
      }
      toolCalls.push(tc);
      nextToolIndex += 1;
    }
  }

  return {
    contentText,
    toolCalls,
    nextToolIndex,
    nextCallCounter,
  };
}

export function formatOpenAISseChunk(params: {
  id: string;
  model: string;
  delta?: { content?: string; tool_calls?: OpenAIToolCall[] };
  finishReason?: 'stop' | 'tool_calls' | 'length' | null;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}): string {
  const payload: Record<string, unknown> = {
    id: params.id,
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: params.model,
    choices: [
      {
        index: 0,
        delta: params.delta ?? {},
        finish_reason: params.finishReason ?? null,
      },
    ],
  };
  if (params.usage) {
    payload.usage = params.usage;
  }
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export function buildOpenAICompletionFromResponse(
  response: GenerateContentResponse,
  model: string,
  completionId: string
): Record<string, unknown> {
  const parts = response.candidates?.[0]?.content?.parts;
  const extracted = extractOpenAIDeltaFromParts(parts, 0, 1);
  const hasToolCalls = extracted.toolCalls.length > 0;
  const usageMeta = response.usageMetadata;

  return {
    id: completionId,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: extracted.contentText || null,
          ...(hasToolCalls ? { tool_calls: extracted.toolCalls } : {}),
        },
        finish_reason: hasToolCalls ? 'tool_calls' : 'stop',
      },
    ],
    usage: usageMeta
      ? {
          prompt_tokens: usageMeta.promptTokenCount ?? 0,
          completion_tokens: usageMeta.candidatesTokenCount ?? 0,
          total_tokens: usageMeta.totalTokenCount ?? 0,
        }
      : undefined,
  };
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
  });
}

function getHttpStatusFromError(err: unknown): number {
  if (err && typeof err === 'object' && 'status' in err) {
    const code = Number((err as { status?: unknown }).status);
    if (Number.isInteger(code) && code >= 400 && code < 600) return code;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('503') || msg.includes('UNAVAILABLE')) return 503;
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) return 403;
  if (msg.includes('401') || msg.includes('API_KEY_INVALID')) return 401;
  if (msg.includes('400') || msg.includes('INVALID_ARGUMENT')) return 400;
  return 502;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getCandidateModels(primaryModel: string): string[] {
  const candidates = [primaryModel];
  for (const model of [DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]) {
    if (!candidates.includes(model)) {
      candidates.push(model);
    }
  }
  return candidates;
}

export async function generateGeminiWithFallback(
  ai: GoogleGenAI,
  mapped: MappedGeminiRequest,
  stream: boolean
): Promise<
  | {
      stream: true;
      modelUsed: string;
      iterator: AsyncGenerator<GenerateContentResponse>;
    }
  | {
      stream: false;
      modelUsed: string;
      response: GenerateContentResponse;
    }
> {
  const baseConfig = {
    ...(mapped.systemInstruction ? { systemInstruction: mapped.systemInstruction } : {}),
    ...(mapped.maxOutputTokens ? { maxOutputTokens: mapped.maxOutputTokens } : {}),
    ...(mapped.tools ? { tools: mapped.tools } : {}),
    ...(mapped.toolConfig ? { toolConfig: mapped.toolConfig } : {}),
  };

  const candidates = getCandidateModels(mapped.model);
  let lastError: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const modelName = candidates[i];
    const config = modelName.startsWith('gemini-4-')
      ? { ...baseConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
      : baseConfig;
    const maxAttempts = candidates.length > 1 ? 1 : 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        if (stream) {
          const iterator = await ai.models.generateContentStream({
            model: modelName,
            contents: mapped.contents,
            config,
          });
          return { stream: true, modelUsed: modelName, iterator };
        }
        const response = await ai.models.generateContent({
          model: modelName,
          contents: mapped.contents,
          config,
        });
        return { stream: false, modelUsed: modelName, response };
      } catch (err) {
        lastError = err;
        const status = getHttpStatusFromError(err);
        const transient = status === 503 || status === 429;
        if (!transient) throw err;
        if (attempt + 1 < maxAttempts) {
          await sleep(380);
        }
      }
    }
  }

  throw lastError;
}

export function formatGeminiErrorResponse(err: unknown): { status: number; message: string } {
  const status = getHttpStatusFromError(err);
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403 || rawMsg.includes('API_KEY_INVALID')) {
    return {
      status,
      message:
        'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message:
        'Gemini free-tier rate limit reached temporarily. Please wait a moment and try again.',
    };
  }
  if (status === 503) {
    return {
      status: 503,
      message:
        'Gemini model is temporarily busy due to high demand. Please retry in a few seconds.',
    };
  }
  return {
    status,
    message: rawMsg.slice(0, 320) || `Gemini upstream error (${status})`,
  };
}
