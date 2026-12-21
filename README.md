# सूक्ष्म · Sūkṣma

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Open Agentic Web](https://img.shields.io/badge/OAW-Stage%201%20PASS-10b981.svg)](https://suksma-alpha.vercel.app/agent-manifest.json)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-6366f1.svg)](https://suksma-alpha.vercel.app/agent-mcp.json)
[![Live Demo](https://img.shields.io/badge/Live-suksma--alpha.vercel.app-0ea5e9.svg)](https://suksma-alpha.vercel.app/)

Deterministic **Open Agentic Web** quantum chemistry workbench and read-only MCP oracle powered by **PySCF 2.9.0** (`libcint` / `libxc`), **qc-iodata 1.0.1** Molden round-trip audits, PubChem 3D coordinate lookup, and a 3-agent browser runtime (`nsdeploy`).

- **Live Landing & Playground:** https://suksma-alpha.vercel.app/
- **Full IDE Workbench:** https://suksma-alpha.vercel.app/workbench
- **Agent Manifest:** https://suksma-alpha.vercel.app/agent-manifest.json
- **Public MCP Endpoint:** `POST https://suksma-alpha.vercel.app/api/mcp`

## Highlights

- **Grounded SCF/DFT Compute:** `HF`, `B3LYP`, `PBE`, and `PBE0` with `sto-3g`, `3-21g`, `6-31g*`, `def2-svp`, `def2-tzvp`, and `cc-pvdz` on PySCF (`Z=1..86` Stuttgart-Dresden ECPs); qualitative `builtin-ts` fallback clearly marked with `fallback_reason` and `validation.status: "warn"` for `Z>86` or heavy-basis fallback runs.
- **Wavefunction & Spin Auditing:** Automatic Molden round-trip check (`qc-iodata 1.0.1`), symmetry zero-dipole checks, open-shell spin-contamination warnings (`Δ⟨S²⟩ > 0.25`), and fail-closed rejection of `MP2`, `CCSD(T)`, geometry optimization, and `>25`-atom systems.
- **3-Agent Browser Network:** `quantum_coordinator`, `calculation_specialist`, and `benchmark_specialist` with 9 local `website_*` actions (including `control_workbench_view` for live 3D/SVG/HOMO/LUMO/tab control) plus consent-gated delegation to external peer [CiteGuard Desk](https://citeguard-desk.netlify.app/).
- **Publication-Ready Reports:** PySCF Matplotlib PDF reports with real 2D HOMO/LUMO orbital contour slices and automatic offline pure-vector PDF backup.
- **Multi-Provider BYOK:** Site-funded Gemini proxy by default, plus browser-local keys for OpenAI, Gemini, OpenRouter (OAuth PKCE), Groq, DeepSeek, xAI, Anthropic, Mistral, Together, Fireworks, Cerebras, HF Router, Cohere, and local Ollama/LM Studio/vLLM.

## Quick MCP Example

```bash
curl -s -X POST https://suksma-alpha.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "verify_molecule_properties",
      "arguments": { "molecule": "water", "method": "HF", "basis": "sto-3g" }
    }
  }'
```

## Link Sūkṣma From Your Agentic Site

Add `https://suksma-alpha.vercel.app` to `allowed_peers` in your `agent-manifest.json` and call our public read-only MCP endpoint (`/api/mcp`) or reference our exported network in your agent's `tools`:

```json
"tools": ["https://suksma-alpha.vercel.app/quantum_chem"]
```

## Local Setup

- **Node.js 22+**
- Optional: **Python 3.11+ with PySCF** (`pyscf-service/`) — when `PYSCF_SERVICE_URL` is unset, `Sūkṣma` runs its built-in TypeScript RHF/UHF/B3LYP solver across all 118 elements.

```bash
npm install
cp .env.example .env   # set GEMINI_API_KEY (and optionally PYSCF_SERVICE_URL)
npm run dev            # Express API + Vite middleware on http://localhost:3000
```

## Scripts

- `npm run dev` — Start the development server (`tsx server.ts`)
- `npm run build` — Build frontend (`vite build`) and Vercel serverless bundle (`api/index.mjs`)
- `npm run lint` — TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run all unit tests (`node --import tsx --test`)
- `npm run network:check` — Validate `public/quantum_chem.hocon`, manifests, and bridge artifacts

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel + Hugging Face Space deployment steps.

## License

MIT License — see [LICENSE](./LICENSE). Upstream `nsdeploy` browser runtime files under `public/runtime/` retain their original license in [public/runtime/LICENSE.txt](./public/runtime/LICENSE.txt).
