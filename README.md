# सूक्ष्म · Sūkṣma

Open Agentic Web computational chemistry workbench powered by deterministic SCF/DFT calculations (`HF` and `B3LYP`), Molden wavefunction validation, and a multi-agent browser runtime.

## Prerequisites

- Node.js
- Optional: Python 3.11+ with PySCF (for running the companion `pyscf-service/` microservice instead of the built-in TypeScript solver)

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and configure any needed environment variables (such as `GEMINI_API_KEY` for the same-origin `/api/llm/v1` proxy, or `PYSCF_SERVICE_URL` to connect the Python PySCF backend).

3. Run the development server:

   ```bash
   npm run dev
   ```

   The app runs Express + Vite middleware from `server.ts` on `http://localhost:3000`.

## Scripts

- `npm run dev` — Start the development server (`tsx server.ts`)
- `npm run build` — Build the frontend bundle with Vite
- `npm run preview` — Preview the Vite production build
- `npm run start` — Start in production mode (`NODE_ENV=production tsx server.ts`)
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
