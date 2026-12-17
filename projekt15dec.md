# सूक्ष्म · Sūkṣma — Project Master Reference (`projekt15dec.md`)

**Date:** December 15, 2026 *(rebranded to सूक्ष्म · Sūkṣma on December 17, 2026)*  
**Project Name:** सूक्ष्म · Sūkṣma (`suksma`)  
**Target Event:** [Open Agentic Web Challenge (Cognizant / Devpost)](https://cognizant-agenticweb.devpost.com/)  
**Submission Deadline:** January 11, 2027 (16:00 UTC / 8:00 AM PST)  
**Document Purpose:** Complete engineering, conformance, and roadmap snapshot of the repository as of December 15, 2026—covering architecture, implemented capabilities, recent cleanup, verified bugs/gaps, hackathon scoring, and the prioritized path to hosting and Rank 1.

---

## 1. Executive Summary

**सूक्ष्म · Sūkṣma** is an Open Agentic Web computational quantum chemistry workbench designed to solve a concrete scientific AI problem: **LLMs hallucinate quantum chemical properties** (total energies, HOMO–LUMO gaps, dipole moments, spin states) when asked directly.

Instead of wrapping a chatbot around guessed numbers, `Sūkṣma` pairs:
1. **A declarative 3-agent browser network** (`quantum_chem.hocon` / `quantum_chem.network.json`) executed client-side via the `nsdeploy` runtime (MVP Profile 0.3).
2. **Deterministic electronic-structure compute** via two tiers:
   - **Primary optional backend:** A Python FastAPI + **PySCF** (`libcint` / `libxc`) microservice (`pyscf-service/app.py`).
   - **Built-in TypeScript fallback solver (`src/quantum/`):** Real Gaussian-basis RHF/UHF and B3LYP RKS/UKS SCF/DFT running in Node worker threads.
3. **Fail-closed scientific guardrails:** HTTP `422` rejection of unsupported methods (`CCSD(T)`, `MP2`) or unparametrized complex molecule names without coordinates (e.g., `aspirin`), electron/spin parity enforcement, Molden wavefunction serialization/round-trip audit, and symmetry zero-dipole validation.

**Current Status:**
- Application code, UI, built-in TS solver, PySCF microservice, Gemini SSE proxy, and agent manifests are implemented locally.
- **Not yet hosted.** `node_modules/` is not installed in the current Windows workspace (`node`, `npm`, `bun` not on `PATH` in this environment), so local typechecks/builds/tests have not yet been executed here.
- **All AI Studio build artifacts and traces were removed on Dec 15, 2026** (see Section 4).

---

## 2. Repository Structure & File Inventory

```text
suksma/
├── Dockerfile                        # Unified Node 22 + Python 3.11 PySCF container (HF Spaces ready)
├── start.sh                          # Container startup script launching PySCF + server.ts
├── index.html                        # App entry HTML, OG tags, Google Fonts, inline theme bootstrap
├── package.json                      # Name: "suksma"; Vite 8, React 19, Three.js, @google/genai, Express, tsx
├── tsconfig.json                     # TypeScript config (ES2022, bundler resolution, noEmit)
├── vite.config.ts                    # Vite + React + Tailwind v4 plugin config
├── server.ts                         # Express backend + Vite middleware + /api/* + /api/llm/v1 Gemini proxy
├── .env.example                      # Environment variable template (GEMINI_API_KEY, PYSCF_*)
├── .gitignore / .dockerignore        # Ignore rules
├── bun.lock                          # Bun lockfile (note: docs/scripts use npm)
├── README.md                         # Project setup & scripts guide
├── DEPLOYMENT.md                     # Railway + Docker Compose guide (NEEDS FIXES — see §5)
├── docker-compose.yml                # Multi-service compose config (NEEDS FIXES — see §5)
├── railway.json                      # Root Railway deploy config (references missing Dockerfile)
├── projekt15dec.md                   # This snapshot document
│
├── public/                           # Static assets & Open Agentic Web protocol artifacts
│   ├── agent-manifest.json           # Site manifest (rewritten dynamically by server.ts for base_url)
│   ├── agent-mcp.json                # MCP availability descriptor (currently available: false)
│   ├── links.json                    # Network export map
│   ├── quantum_chem.hocon            # Source HOCON definition (3 agents, grounding_rules, cruse v1)
│   ├── quantum_chem.network.json     # Compiled JSON network graph
│   ├── site-actions.js               # Page-local action registry (6 tools registered for browser runtime)
│   ├── .well-known/
│   │   ├── agent-card.json           # A2A-style capability card
│   │   ├── nsdeploy.json             # Link discovery descriptor (synced with agent-manifest.json)
│   │   └── nsdeploy-agent.json       # Copy of agent_mcp descriptor
│   ├── bridge/
│   │   ├── action-bridge.html        # Hidden-frame cross-origin bridge page
│   │   ├── agent-manifest.json       # Bridge manifest naming ./bridge-actions.js
│   │   └── bridge-actions.js         # Read-only actions shared cross-origin (3 metadata actions)
│   └── runtime/                      # Copied & edited nsdeploy browser runtime (Apache 2.0)
│       ├── README.md                 # Documents exact edits made to upstream nsdeploy commit 53a787c
│       ├── index.js, engine.js, runner.js, ui.js, cruse.js, action-transport.js, ...
│       └── generated/                # agent-runner.bundle.js + transpiled neuro-san kernel files
│
├── pyscf-service/                    # Companion genuine PySCF FastAPI microservice
│   ├── app.py                        # FastAPI endpoints: /health, /calculate, /benchmark
│   ├── requirements.txt              # fastapi, uvicorn, pydantic, numpy, scipy, pyscf
│   └── railway.json                  # Railway config (references missing pyscf-service/Dockerfile)
│
├── scripts/
│   └── build_network.mjs             # HOCON -> .network.json compiler & manifest validator
├── templates/                        # Copied agentify-website reference templates (network.hocon, bridge)
│
└── src/
    ├── main.tsx / App.tsx / index.css
    ├── types/quantum.ts              # Shared Request/Output/Validation/Benchmark interfaces
    ├── components/
    │   ├── AgentRuntimePanel.tsx     # Mounts nsdeploy into #agent-app + custom benchmark review dialog
    │   ├── SpecConformancePanel.tsx  # Protocol file links + /api/capabilities & 422 test buttons
    │   ├── MoleculeViewer.tsx        # 3D molecular viewport wrapper (ball-stick / spacefill, dipole)
    │   ├── PeriodicTableModal.tsx    # Interactive 118-element periodic table (atom / dimer / hydride)
    │   ├── OrbitalAndScfCharts.tsx   # Frontier MO energy ladder + DIIS SCF convergence log plot
    │   ├── BenchmarkTable.tsx        # 5x2 benchmark matrix + CSV/JSON download buttons
    │   ├── PipelineShowcase.tsx      # 4-stage execution walkthrough populated from active run
    │   ├── BrandMark.tsx             # सूक्ष्म -> Sūkṣma animated brand wordmark
    │   ├── AmbientFieldCanvas.tsx    # Decorative dipole lattice canvas
    │   ├── CursorTrailCanvas.tsx     # Decorative cursor trail canvas
    │   ├── Magnetic.tsx              # Spring-follow wrapper for buttons
    │   └── MaskedText.tsx            # Reveal typography wrapper
    ├── motion/
    │   ├── SmoothScrollProvider.tsx  # Lenis + GSAP ticker integration
    │   ├── config.ts, physics.ts, trail.ts
    │   └── physics.test.ts, trail.test.ts
    ├── quantum/
    │   ├── constants.ts              # 7 presets, CODATA constants, XYZ parser, resolveSystemSpec()
    │   ├── elements.ts               # All 118 elements (H..Og): radii, CPK colors, ground 2S, ECP cores
    │   ├── basis.ts                  # Exact EMSL STO-3G & 6-31G* (H..Ne) + Slater/ECP shells (Na..Og)
    │   ├── integrals.ts              # Boys Taylor table + McMurchie-Davidson 1e/2e Gaussian integrals
    │   ├── xc.ts                     # Becke fuzzy-Voronoi grid + Lebedev-26 B3LYP XC evaluator
    │   ├── scf.ts                    # Jacobi eigensolver + Pulay DIIS RHF/UHF/RKS/UKS solver
    │   ├── molden.ts                 # Molden serializer & parser
    │   ├── validator.ts              # Validation checks + runSingleCalculation()
    │   ├── benchmark.ts              # Multi-molecule suite + CSV formatter
    │   ├── worker-pool.ts            # Node worker_threads pool + calc cache
    │   ├── calc-worker.ts            # Worker thread entry
    │   └── quantum.test.ts           # Unit tests (H2O, CH4, CH2O, H, Fe, Au, Og, HCl, fail-closed)
    ├── server/
    │   ├── geminiProxy.ts / geminiProxy.test.ts
    │   ├── manifestOrigin.ts / manifestOrigin.test.ts
    │   └── pyscfClient.ts / pyscfClient.test.ts
    └── utils/
        ├── molecule3d.ts / molecule3d.test.ts
        ├── moleculeScene.ts          # Three.js PBR scene controller
        └── reportExport.ts / reportExport.test.ts
```

---

## 3. Implemented Capabilities & Technical Highlights

### A. Quantum Chemistry Engines
1. **Built-in TypeScript Solver (`src/quantum/`):**
   - **Methods:** `HF` (`RHF` / `UHF`) and `B3LYP` (`RKS` / `UKS`, 20% HF exchange + Slater/B88/VWN5/LYP on Becke fuzzy-Voronoi + Lebedev-26 grid).
   - **Basis sets:** `sto-3g` and `6-31g*`.
     - `Z = 1..10` (`H..Ne`): Exact EMSL Gaussian exponents and contraction coefficients.
     - `Z = 11..36` (`Na..Kr`): Analytical Slater-zeta scaled all-electron shells.
     - `Z = 37..118` (`Rb..Og`): Heuristic scalar valence ECP + Gaussian core-repulsion projector.
   - **Integrals & SCF:** Precomputed Boys Taylor table (`BOYS_TABLE`), McMurchie-Davidson Hermite Gaussian recurrence (`S`, `T`, `V_ne`, dipole, sparse 2e ERIs), symmetric orthogonalization `S^(-1/2)`, Jacobi eigensolver, and Pulay DIIS extrapolation (capped at 140 Cartesian AOs, 20 atoms).
   - **Systems Supported:** 7 presets (`water`, `methane`, `ethylene`, `formaldehyde`, `benzene`, `ammonia`, `co2`), all 118 elements by symbol/name, homonuclear diatomics (`N2`, `O2`, etc.), simple binary hydrides (`HCl`, `LiH`), and custom Cartesian XYZ text (`charge` `-6..+6`, `spin` `0..12`).
   - **Exports:** Pure-TypeScript binary `%PDF-1.4` generator (valid xref offsets, multi-page pagination) and structured CSV export (`src/utils/reportExport.ts`).

2. **Companion PySCF Microservice (`pyscf-service/app.py`):**
   - Optional FastAPI service activated when `PYSCF_SERVICE_URL` is configured.
   - Supports spherical-harmonic `HF`, `B3LYP`, `PBE`, `PBE0` across `sto-3g`, `3-21g`, `6-31g*`, `def2-svp`, `def2-tzvp`, and `cc-pvdz` (with Stuttgart-Dresden ECPs for `Z = 37..86` on `def2-svp` / `def2-tzvp`).
   - Bearer token auth (`PYSCF_SERVICE_TOKEN` via `hmac.compare_digest`), bounded LRU result cache (`OrderedDict`, max 256), and concurrency semaphore (`PYSCF_MAX_CONCURRENCY`).

### B. Backend & LLM Proxy (`server.ts`)
- **API Endpoints:**
  - `GET /api/health` — Reports active engine (`pyscf` vs `builtin-ts`), PySCF probe status, and `gemini_proxy_ready`.
  - `GET /api/capabilities` — CORS-enabled JSON describing supported molecules, methods, basis models, validation checks, and output schema.
  - `POST /api/calculate` — Validates input fail-closed (HTTP `422`), forwards to PySCF if configured (with optional fallback), else dispatches to worker pool (`worker-pool.ts`).
  - `POST /api/benchmark` — Runs 1–7 targets × 1–4 method specs; returns results + `/api/results/csv` and `/api/results/json`.
  - `GET /api/results/csv` & `GET /api/results/json` — Exports latest benchmark results.
  - `POST /api/validate-molden` — Parses Molden text (`[Molden Format]`).
  - `GET /api/llm/v1/models` & `POST /api/llm/v1/chat/completions` — OpenAI-compatible SSE proxy over `@google/genai` (`DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen'`, `FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite'`), preserving Gemini `thought_signature` on tool calls (`src/server/geminiProxy.ts`).
- **Dynamic Manifest Origin (`src/server/manifestOrigin.ts`):** Rewrites `llm_router.base_url` in `/agent-manifest.json` using `x-forwarded-host` / `origin` / `referer` / `sec-fetch-site` so remote proxy hosts never advertise `localhost:3000`.

### C. Open Agentic Web Layer (`public/` & `AgentRuntimePanel.tsx`)
- **Agent Graph (`public/quantum_chem.hocon`):**
  - `quantum_coordinator` (front agent) → delegates to `calculation_specialist` or `benchmark_specialist`, or invokes `website_*` tools directly.
  - Explicit `grounding_rules` forbidding hallucination and instructing fail-closed refusal on unsupported tasks.
- **Registered Page Actions (`public/site-actions.js`):**
  1. `get_supported_molecules` (`read`)
  2. `get_supported_methods` (`read`)
  3. `get_workbench_state` (`read`)
  4. `run_calculation` (`write`) — updates React UI via `window.__qchemWorkbench`
  5. `benchmark_molecules` (`irreversible`) — triggers custom `<dialog>` consent confirmation
  6. `get_quantum_capabilities` (`read`)
- **Cross-Origin Bridge (`public/bridge/bridge-actions.js`):** Exposes 3 read-only metadata actions (`get_quantum_capabilities`, `get_supported_molecules`, `get_supported_methods`) to `callerOrigins: ['*']`.

---

## 4. Cleanup Completed on December 15, 2026

All **AI Studio Build** traces were identified and removed from the repository:
1. **Deleted `.aistudio/`** (58 internal agent verification screenshots and `.system_generated` brain artifacts).
2. **Deleted `public/assets/aistudio/`** (and empty `public/assets/`), removing `image_1a3360d0.png` (`ais-dev-*.run.app` screenshot) and `project_spec_v1.1_f9a89d5f.md` (which had been exposed in `public/`).
3. **Deleted `metadata.json`** (unused AI Studio applet manifest with `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`).
4. **Rewrote `README.md`** to remove the Google AI Studio banner, `# Run and deploy your AI Studio app` header, and `https://ai.studio/apps/...` link.
5. **Cleaned `.env.example`** to remove the `"AI Studio Secrets"` comment, `"MY_GEMINI_API_KEY"` placeholder, and unused `APP_URL="MY_APP_URL"`.
6. **Cleaned `package.json`** (`"name"` set to `"suksma"`).
7. **Cleaned `vite.config.ts`** to remove the unused `copy-unbundled-src-assets` (`generate_image output`) plugin and the `DISABLE_HMR` / `during agent edits` AI Studio comments.
8. **Cleaned server proxy & tests:**
   - Removed `'User-Agent': 'aistudio-build'` from `createGeminiClient()` in `src/server/geminiProxy.ts`.
   - Updated reverse-proxy comment in `src/server/manifestOrigin.ts` and test hostnames (`suksma-demo...`) in `src/server/manifestOrigin.test.ts`.
9. **Rebranded & Containerized (Dec 17, 2026):**
   - Unified all UI, manifests, exports, CSS, runtime aliases, and services under **सूक्ष्म · Sūkṣma** (`suksma`) and synced `.well-known/nsdeploy.json`.
   - Added root `Dockerfile`, `start.sh`, and cleaned `.gitignore` / `.dockerignore` for Hugging Face Docker Spaces.

> **Retained upstream runtime file note:** `public/runtime/ui.js` and `public/runtime/README.md` still reference `"Google AI Studio"` strictly as one of several visitor-selectable BYOK LLM providers in the copied `nsdeploy` runtime (alongside Otari, Groq, and OpenRouter). This is part of `nsdeploy` functionality and was intentionally left untouched.

---

## 5. Known Bugs, Conformance Gaps & Technical Debt (Observed in Audit)

### A. Critical Hosting & Conformance Blockers
1. **Broken Deployment Docs (`DEPLOYMENT.md` & `docker-compose.yml`):**
   - `DEPLOYMENT.md` and `docker-compose.yml` still instruct setting `GROQ_API_KEY` instead of `GEMINI_API_KEY`, and `pyscf-service/` lacks its own standalone `Dockerfile` for multi-service compose.
2. **Manifest Accuracy Mismatches:**
   - `public/agent-manifest.json` declares `"deployment": { "mode": "static" }` even though `/api/calculate`, `/api/benchmark`, `/api/capabilities`, and `/api/llm/v1` require `server.ts`.
   - `src/components/SpecConformancePanel.tsx` states `"unmodified nsDeploy runtime"`, contradicting `public/runtime/README.md` (which documents `agentify-website` edits).
3. **Missing Main-Document CSP & Trusted Types + Incomplete CORS:**
   - `server.ts` only sets CSP on `/runtime/sandbox-worker.js`; `/` (`index.html`) lacks `Content-Security-Policy` and `require-trusted-types-for 'script'; trusted-types agentify-website`.
   - `server.ts` omits `Access-Control-Allow-Origin: *` on `/bridge/*` and `/site-actions.js`.

### B. Functional, Scientific & Security Bugs
5. **Connecting PySCF Breaks `Ag`, `Au`, and `Og` (`src/server/pyscfClient.ts` + `pyscf-service/app.py`):**
   - `App.tsx` highlights `Og` (Z=118), `Au` (Z=79), and `Ag` (Z=47) in `QUICK_ELEMENTS`, and `quantum_chem.hocon` explicitly instructs the agent to run them.
   - When `PYSCF_SERVICE_URL` is connected, PySCF returns HTTP `422` for `sto-3g`/`6-31g*` on heavy elements (`Z > 36/54/86`). Because `pyscfClient.ts` sets `fallbackAllowed = !isClientError` (`false` for HTTP `422`), connecting PySCF breaks heavy-element presets instead of routing `Z=37..86` to `def2-svp` (with ECP) or safely falling back.
6. **`iodata_roundtrip` Labeling Mismatch:**
   - API/UI reports `checks.iodata_roundtrip`, but `pyscf-service/requirements.txt` does **not** include `iodata` (`audit_molden_text` checks `Occup=` via regex) and the TS solver uses its own `parseMolden()`.
   - In `builtin-ts`, `Z > 10` uses heuristic Slater-zeta / scalar-ECP models rather than standard EMSL basis tables; UI/notes should label this transparently.
7. **Consent Dialog Focus Bug (`src/components/AgentRuntimePanel.tsx`):**
   - Line 180 calls `heading.focus()` without `heading.tabIndex = -1`, so browser focus lands on `"Run Benchmark Batch"`—allowing a stray `Enter` key to confirm an `irreversible` action.
   - Lines 184–188 overwrite the initial bot greeting to claim `"Site-funded Google Gemini router active"` unconditionally, even if `GEMINI_API_KEY` is missing or the user enabled BYOK.
8. **Cache & Concurrency Bugs:**
   - `src/quantum/validator.ts` (`runSingleCalculation`) runs `runScfSolver(req)` **before** checking `calcCache.get(key)`.
   - `server.ts` stores `lastPyscfBenchmarkResults` in shared global memory across all sessions, runs a 10-calculation benchmark on a bare `GET /api/results/csv` if empty, and uses an unbounded in-memory `rateBuckets` `Map` with no daily global Gemini spend cap.
9. **Build / Tooling Mess:**
   - `package.json` has `"version": "0.0.0"`, a broken POSIX-only `"clean": "rm -rf dist server.js"`, and no `"test"` or `"network:check"` scripts despite having 6 `*.test.ts` files and `scripts/build_network.mjs`.
   - `bun.lock` exists alongside `npm` instructions; `scripts/` and `templates/` from the `agentify-website` skill remain unintegrated at repo root.

### C. Open Agentic Web Interop & Design Weaknesses
10. **Single-Site Silo:**
    - `allowed_peers: []`, `linking.imports: []`, `agent_mcp.available: false`, and `bridge/bridge-actions.js` does not expose `run_calculation` or a verification action—so external agentic sites cannot actually use `Sūkṣma` as a computational chemistry oracle.
11. **"AI Demo" Visual Overload:**
    - Rainbow prism gradients (`src/index.css`), `CursorTrailCanvas`, `AmbientFieldCanvas`, and `Magnetic` button wobble clutter a serious scientific tool, whereas 3D molecular orbital lobe rendering (already computable from `moCoeffs` in `scf.ts`) is not yet implemented.

---

## 6. Open Agentic Web Challenge Evaluation (Dec 15 Snapshot)

| Criterion (25 pts each) | Current Score (if hosted as-is) | Potential After Fixes |
|---|---|---|
| Technological Implementation | 18 / 25 | 23 / 25 |
| Design | 16 / 25 | 22 / 25 |
| Potential Impact | 16 / 25 | 23 / 25 |
| Quality of the Idea | 18 / 25 | 22 / 25 |
| **Total** | **68 / 100** | **90 / 100** |

- **Current Predicted Placement (once hosted as-is):** Top 15–30% / Honorable Mention (outside Top 3 money prizes due to isolated bridge, missing CSP/Trusted Types, PySCF `Z>36` 422 trap, `iodata` mismatch, and unhosted/broken Docker config).
- **After Executing Roadmap Below:** Genuine Top 1–3 / Rank 1 contender ($5,000 cash + $1,500 Mozilla Otari credits).

---

## 7. Prioritized Roadmap to Hosting & Rank 1

### Phase 1 — Critical Fixes (Before Hosting / Stage 1 Gate)
- [x] Add working root `Dockerfile` (Node 22 + Python 3.11 PySCF + `start.sh`); fix `DEPLOYMENT.md` & `docker-compose.yml` to use `GEMINI_API_KEY` and add `pyscf-service/Dockerfile` if deploying split services.
- [x] Sync `.well-known/nsdeploy.json` with `agent-manifest.json`; run `node scripts/build_network.mjs public/quantum_chem.hocon --manifest public/agent-manifest.json --check` in CI/local Node.
- [ ] Fix PySCF heavy-element routing (`Z=37..86` → `def2-svp` with ECP or controlled fallback for `Z>86` / unsupported basis sets so `Ag`, `Au`, `Og` never fail with 422).
- [ ] Install real `iodata` in `pyscf-service/requirements.txt` and call `iodata.load_one(..., fmt="molden")` in `pyscf-service/app.py` (or rename TS fallback check accurately to `molden_roundtrip`).
- [ ] Add `Content-Security-Policy` + Trusted Types (`require-trusted-types-for 'script'; trusted-types agentify-website`) on `/` and CORS headers on `/bridge/*` and `/site-actions.js` in `server.ts`.
- [ ] Fix `heading.tabIndex = -1` and `/api/health`-aware greeting in `AgentRuntimePanel.tsx`, fix cache order in `validator.ts`, add TTL cleanup + daily global cap to `rateLimit` in `server.ts`, and remove shared global mutation on `GET /api/results/*`.
- [ ] Wire `"test"` and `"network:check"` scripts into `package.json` and fix `"clean"` for cross-platform use.

### Phase 2 — Rank-1 Differentiators
- [ ] **Cross-Origin Quantum Oracle:** Expose a read-effect `verify_molecule_properties` / `run_calculation` action in `public/bridge/bridge-actions.js` + implement a real `/mcp` endpoint (`agent_mcp.available: true`).
- [ ] **Companion Peer Agentic Site:** Deploy a small second static agentic site (e.g., *Chemistry Claim / Homework Fact-Checker*) that calls `Sūkṣma` cross-origin via `action-bridge.html` / `/mcp` to verify molecular numbers live in the demo.
- [ ] **Scientific UI Upgrade:** Replace `CursorTrailCanvas` / `AmbientFieldCanvas` / rainbow borders with clean scientific instrumentation and add **3D HOMO/LUMO orbital lobes** in `MoleculeViewer.tsx` from `moCoeffs`.
- [ ] **Open-Source Reusable Package:** Document and publish the standalone TS SCF/DFT + Molden validator core (`src/quantum/`) with PySCF parity tables.
- [ ] **Deploy & Submit:** Host live HTTPS site (Railway / Cloud Run), verify all `*.test.ts` + live CORS/CSP/Trusted Types checks, record a crisp <2 min narrated YouTube browser demo, and write the Devpost entry in your own words before **Jan 11, 2027**.

---

## 8. Environment Variables & Local Commands

### Environment Variables (`.env.example`)
| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Gemini API key for `/api/llm/v1` (optional if visitors use BYOK) |
| `PYSCF_SERVICE_URL` | Optional URL of `pyscf-service` (uses built-in TS solver when unset) |
| `PYSCF_SERVICE_TOKEN` | Optional shared Bearer token verified by `pyscf-service` |
| `PYSCF_ALLOW_FALLBACK` | `"true"` (default) falls back to TS solver if PySCF is unreachable; `"false"` enforces PySCF |
| `PYSCF_TIMEOUT_MS` | Per-calculation timeout in ms (`2000`–`300000`, default `90000`) |

### Commands (`package.json`)
- `npm install` — Install dependencies (once Node.js is available)
- `npm run dev` — Start `tsx server.ts` on `http://localhost:3000`
- `npm run build` — Build frontend bundle to `dist/`
- `npm run start` — Serve production build (`NODE_ENV=production tsx server.ts`)
- `npm run lint` — Run `tsc --noEmit`
