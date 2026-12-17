# सूक्ष्म · Sūkṣma

Open Agentic Web computational quantum chemistry workbench powered by deterministic ab-initio SCF/DFT calculations (`HF`, `B3LYP`, `PBE`, `PBE0`), PubChem 3D geometry lookup, Molden wavefunction validation, and a multi-agent browser runtime (`nsdeploy`).

## Prerequisites

- **Node.js 22+**
- Optional: **Python 3.11+ with PySCF** (or a Hugging Face Gradio Space running `pyscf-service/`) — when unset, `Sūkṣma` automatically runs its built-in TypeScript RHF/UHF/B3LYP solver across all 118 elements.

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (and optionally `PYSCF_SERVICE_URL`).

3. Run locally:

   ```bash
   npm run dev
   ```

   Runs Express API routes + Vite dev middleware on `http://localhost:3000`.

## Scripts

- `npm run dev` — Start the development server (`tsx server.ts`)
- `npm run build` — Build frontend (`vite build`) and Vercel serverless bundle (`api/index.mjs`)
- `npm run start` — Start in production mode (`NODE_ENV=production tsx server.ts`)
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run all unit tests (`node --import tsx --test`)
- `npm run network:check` — Validate `public/quantum_chem.hocon`, manifests, and bridge artifacts

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel + Hugging Face Gradio ZeroGPU deployment steps.
