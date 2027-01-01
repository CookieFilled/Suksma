# सूक्ष्म · Sūkṣma

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Open Agentic Web](https://img.shields.io/badge/OAW-Stage%201%20PASS-10b981.svg)](https://suksma-alpha.vercel.app/agent-manifest.json)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-6366f1.svg)](https://suksma-alpha.vercel.app/api/mcp)
[![Ed25519 Oracle](https://img.shields.io/badge/Receipts-Ed25519%20Signed-f59e0b.svg)](https://suksma-alpha.vercel.app/.well-known/suksma-oracle-key.json)
[![Peer Verifier](https://img.shields.io/badge/Peer-Quantum%20Fact--Checker-14b8a6.svg)](https://quantum-factcheck-tau.vercel.app/)
[![Live Demo](https://img.shields.io/badge/Live-suksma--alpha.vercel.app-0ea5e9.svg)](https://suksma-alpha.vercel.app/)

**Deterministic, cryptographically verifiable quantum chemistry for the Open Agentic Web.**

LLMs confidently hallucinate molecular energies and dipoles — and commercial quantum chemistry suites cost thousands per year. **Sūkṣma** runs real **PySCF 2.9.0** (`libcint` / `libxc`) calculations with **qc-iodata 1.0.1** Molden round-trip checks right in a browser tab, signs every oracle result with **Ed25519**, and ships an independent second-origin **Quantum Fact-Checker** that catches fake chemistry math in under a second with zero shared cookies.

- **Landing & Live Playground:** https://suksma-alpha.vercel.app/
- **Full 3D Workbench:** https://suksma-alpha.vercel.app/workbench
- **Independent Peer Fact-Checker:** https://quantum-factcheck-tau.vercel.app/
- **Public MCP Endpoint:** `POST https://suksma-alpha.vercel.app/api/mcp` (alias `/mcp`)
- **Agent Manifest:** https://suksma-alpha.vercel.app/agent-manifest.json (and `/.well-known/agent-manifest.json`)
- **Agent Card:** https://suksma-alpha.vercel.app/.well-known/agent-card.json
- **Ed25519 Public Key:** https://suksma-alpha.vercel.app/.well-known/suksma-oracle-key.json

---

## Architecture — Split-Authority Dual Agents & Cross-Origin Peers

```mermaid
flowchart LR
  User["User / Judge"] --> Kana["Kaṇa (कण)\nZero-compute tutor\n3-layer numeric firewall"]
  User --> Sutra["Sūtra (सूत्र)\n3-agent nsdeploy runtime\nPySCF / builtin-ts"]
  Kana -->|"Direct POST /api/mcp\n(chat stays isolated)"| MCP["Sūkṣma MCP Oracle\n6 read-only tools\nEd25519 signed receipts"]
  Sutra --> PySCF["PySCF 2.9.0 + qc-iodata 1.0.1\n(HF Spaces or BYO-Compute)"]
  Sutra -->|"Consent-gated"| CiteGuard["CiteGuard Desk\n(DOI / retraction peer)"]
  FC["Quantum Fact-Checker\nquantum-factcheck-tau.vercel.app"] -->|"Cross-origin POST /api/mcp\n+ Web Crypto verify"| MCP
```

- **Sūtra (`quantum_coordinator`):** Orchestrates `calculation_specialist` and `benchmark_specialist` with **9 local `website_*` browser actions** (3D/SVG/HOMO/LUMO/tab control, PubChem 3D lookups, benchmarks, vector PDFs). Refuses unsupported methods (`MP2`, `CCSD(T)`, geometry optimization, solvation, `>25` atoms) **fail-closed**.
- **Kaṇa (left sidebar tutor):** Zero tool access and a 3-layer numeric firewall so she never invents physical values. When asked for a calculation, she calls `/api/mcp` directly and logs every JSON-RPC request & Ed25519 receipt in **Agent Link** without polluting Sūtra's chat composer.
- **Independent Peer Verification:** [Quantum Fact-Checker](./companion-verifier/) runs on a separate HTTPS origin (`https://quantum-factcheck-tau.vercel.app/`), calls `/api/mcp` cross-origin, fetches `/.well-known/suksma-oracle-key.json`, and verifies signatures locally via browser **Web Crypto**.

---

## Verified Accuracy vs. NIST / CCCBDB

All 7 curated molecules computed deterministically with Sūkṣma's built-in TypeScript solver (`builtin-ts`, EMSL `STO-3G` / `6-31G*`) compared against published **NIST CCCBDB** gas-phase experimental dipole moments:

| Molecule | Formula | HF/sto-3g μ (D) | B3LYP/6-31g* μ (D) | NIST Exp. μ (D) | \|Δμ\| B3LYP |
|---|---|---:|---:|---:|---:|
| Water | H₂O | 1.726 | **2.080** | 1.85 | 0.230 D |
| Formaldehyde | CH₂O | 1.510 | **2.214** | 2.33 | 0.116 D |
| Ammonia | NH₃ | 1.798 | **1.878** | 1.47 | 0.408 D |
| Methane | CH₄ | 0.000 | **0.000** | 0.00 | 0.000 (exact) |
| Ethylene | C₂H₄ | 0.000 | **0.000** | 0.00 | 0.000 (exact) |
| Benzene | C₆H₆ | 0.000 | **0.000** | 0.00 | 0.000 (exact) |
| Carbon Dioxide | CO₂ | 0.000 | **0.000** | 0.00 | 0.000 (exact) |
| **MAE (all 7 / 3 polar)** | — | **0.182 / 0.424 D** | **0.108 / 0.251 D** | NIST CCCBDB | **−41% vs HF** |

### Sample Hallucination Refutation (`H₂O · HF/sto-3g`)

| Unverified LLM Claim | Sūkṣma PySCF 2.9.0 | NIST CCCBDB Reference |
|---|---|---|
| ~~−76.42 Ha · 2.95 D~~ | **−74.962947 Ha · 1.726 D** (Ed25519 VALID) | Gas-phase μ = 1.85 D (Δ = −0.124 D) |

Live verified workbench examples:
- **Glycine (`PubChem CID 750`, B3LYP/6-31G\*):** `-284.413885 Ha`, `ΔE = 6.454 eV`, `μ = 1.592 D`
- **Quintet Iron (`Fe, Z=26`, B3LYP/def2-svp):** Open-shell `⟨S²⟩ = 6.0002 vs 6.0000` spin tracking
- **Gold (`Au, Z=79`, B3LYP/def2-svp):** Relativistic Stuttgart-Dresden ECP (`Z=37..86` on `def2-svp`/`def2-tzvp`)

---

## Reproduce Verification in 10 Seconds

Call Sūkṣma's public read-only MCP oracle (`POST /api/mcp`) and get a signed **Ed25519** receipt:

```bash
curl -s -X POST https://suksma-alpha.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "MCP-Protocol-Version: 2025-06-18" \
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

**6 read-only MCP tools:** `get_quantum_capabilities`, `list_supported_elements`, `resolve_molecule_geometry`, `verify_molecule_properties`, `compare_molecules`, `verify_receipt`.

### Drop-In Receipt Badge (2 Lines)

Embed live cryptographic verification on any site:

```html
<script src="https://suksma-alpha.vercel.app/embed/verify-receipt.js"></script>
<suksma-receipt-badge molecule="water" method="HF" basis="sto-3g"></suksma-receipt-badge>
```

---

## Key Capabilities

- **All 118 Elements (`H..Og`):** Presets, periodic table lookup, PubChem 3D auto-resolution (`≤25` atoms), and custom XYZ input.
- **Wavefunction & Fail-Closed Auditing:** Automatic Molden round-trip hash (`qc-iodata 1.0.1`), symmetry zero-dipole checks, open-shell `⟨S²⟩` spin-contamination warnings, and honest `fallback_reason` / `warn` labeling when `builtin-ts` handles `Z>86` or offline runs.
- **2-Tier Publication PDFs:** PySCF Matplotlib PDF reports with real 2D HOMO/LUMO contour slices and automatic offline pure-vector PDF backup.
- **16 BYOK Presets + BYO-Compute:** Site-funded Gemini proxy by default, plus browser-local keys for **Mozilla Otari (US & EU)**, OpenAI, Gemini, OpenRouter (OAuth PKCE), Groq, DeepSeek, xAI, Anthropic, Mistral, Together, Fireworks, Cerebras, HF Router, Cohere, and local Ollama / LM Studio / vLLM — plus your own **BYO-Compute** PySCF endpoint (`pyscf-service/`).
- **2 Cross-Origin Peers:** [Quantum Fact-Checker](https://quantum-factcheck-tau.vercel.app/) (MCP + Web Crypto consumer) and [CiteGuard Desk](https://citeguard-desk.netlify.app/) (consent-gated DOI/retraction peer).

---

## Link Sūkṣma From Your Agentic Site

Add `https://suksma-alpha.vercel.app` to `allowed_peers` in your `agent-manifest.json` and call `/api/mcp` or reference the exported `nsdeploy` network:

```json
"tools": ["https://suksma-alpha.vercel.app/quantum_chem"]
```

---

## Local Setup

- **Node.js 22+**
- Optional: **Python 3.11+ with PySCF** (`pyscf-service/`) — when `PYSCF_SERVICE_URL` is unset, Sūkṣma falls back transparently to its built-in TypeScript solver across all 118 elements.

```bash
npm install
cp .env.example .env   # set GEMINI_API_KEY (and optionally PYSCF_SERVICE_URL)
npm run dev            # Express API + Vite middleware on http://localhost:3000
```

## Scripts

- `npm run dev` — Start dev server (`tsx server.ts`)
- `npm run build` — Build frontend (`vite build`) + Vercel serverless bundle (`api/index.mjs`)
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm test` — Run all **89** unit tests (`node --import tsx --test`)
- `npm run network:check` — Validate `public/quantum_chem.hocon`, manifests, and bridge artifacts

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel + Hugging Face Space deployment steps and [companion-verifier/README.md](./companion-verifier/README.md) for the standalone peer verifier.

## License

MIT License — see [LICENSE](./LICENSE). Upstream `nsdeploy` browser runtime files under `public/runtime/` retain their original license in [public/runtime/LICENSE.txt](./public/runtime/LICENSE.txt).
