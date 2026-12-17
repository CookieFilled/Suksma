# Deploying सूक्ष्म · Sūkṣma (Vercel + Hugging Face Gradio ZeroGPU)

## Architecture

- **Frontend & Serverless API (`Vercel Hobby`, Free):** Vite React app (`dist/`), Open Agentic Web static artifacts (`public/` with CORS/CSP headers in `vercel.json`), and bundled Express API (`api/index.mjs`) handling `/api/calculate`, `/api/benchmark`, `/api/resolve-molecule`, `/api/capabilities`, `/api/health`, and `/api/llm/v1/*` (Google Gemini proxy).
- **Quantum Chemistry Compute (`Hugging Face Spaces`, Gradio `ZeroGPU [Free]`):** Companion Python FastAPI + **PySCF 2.9** microservice (`pyscf-service/app.py`, port `7860`) executing spherical-harmonic `HF`, `B3LYP`, `PBE`, and `PBE0` calculations across `sto-3g`, `3-21g`, `6-31g*`, `def2-svp`, `def2-tzvp`, and `cc-pvdz` (with Stuttgart-Dresden ECPs for `Z=37..86`, max `25` atoms).
- **Built-in Fallback Solver (`src/quantum/`):** Automatic TypeScript RHF/UHF/B3LYP solver covering all `118` elements (`Z=1..118`) whenever `PYSCF_SERVICE_URL` is unset or unreachable.

---

## 1. Deploy PySCF Engine on Hugging Face Spaces

1. Create a **Public** Space using **Gradio -> Blank** on **`ZeroGPU [Free]`** hardware.
2. Upload the 3 service files from `pyscf-service/`:
   - `pyscf-service/app.py`
   - `pyscf-service/requirements.txt`
   - `pyscf-service/packages.txt`
   *(Keep Hugging Face's auto-generated `README.md` or use `pyscf-service/README.md`.)*
3. *(Optional hardening)* Add `PYSCF_SERVICE_TOKEN` under Space **Settings -> Variables and secrets**.
4. Verify `https://<user>-<space>.hf.space/health` returns `{"status": "ok", "engine": "pyscf", ...}`.

---

## 2. Deploy Web App + API on Vercel

1. Import your GitHub repository into **Vercel (`Vite` preset)** — `vercel.json` builds `dist/` and `api/index.mjs` automatically via `npm run build`.
2. Configure **Environment Variables** in Vercel:
   - `GEMINI_API_KEY`: Google AI Studio key for the same-origin `/api/llm/v1` Gemini proxy
   - `PYSCF_SERVICE_URL`: e.g. `https://<user>-<space>.hf.space` *(no trailing slash)*
   - `PYSCF_SERVICE_TOKEN`: *(same secret if set on Hugging Face)*
   - `PYSCF_ALLOW_FALLBACK`: `true`
   - `PYSCF_TIMEOUT_MS`: `90000`
3. Ensure **Deployment Protection** is disabled for production so public Open Agentic Web discovery (`/agent-manifest.json`, `/bridge/action-bridge.html`) works across origins.

---

## Local Development

```powershell
copy .env.example .env
# Add GEMINI_API_KEY (and optional PYSCF_SERVICE_URL) to .env
npm install
npm run dev
```

Open `http://localhost:3000`.
