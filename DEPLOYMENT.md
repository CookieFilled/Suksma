# Deploying सूक्ष्म · Sūkṣma with Genuine PySCF

## Recommended Host: Railway (2 Services from One GitHub Repo)

Railway runs long-lived Docker containers with private service-to-service networking, so PySCF (`libcint` / `libxc` / `numpy` / `scipy`) runs natively without serverless bundle caps or short request timeouts.

1. Push this repository to GitHub (never commit `.env` or live API keys; generate a fresh `GROQ_API_KEY`).
2. Create a new Railway project from your GitHub repo — this creates the **web** service using the root `Dockerfile`.
3. Click **+ New -> GitHub Repo**, select the same repo, and set its **Root Directory** to `pyscf-service`. Railway detects `pyscf-service/railway.json` and builds the Python 3.11 + PySCF image. Do **not** attach a public domain to `pyscf-service` so it stays private inside Railway's internal network.
4. Generate a shared random secret for `PYSCF_SERVICE_TOKEN` and add these environment variables:

**On `pyscf-service`:**
- `PYSCF_SERVICE_TOKEN` = `<your-random-secret>`
- `PYSCF_MAX_MEMORY` = `1500` (adjust to stay below your Railway container RAM)
- `PYSCF_MAX_CONCURRENCY` = `2`

**On `web`:**
- `GROQ_API_KEY` = `<your-fresh-groq-key>`
- `PYSCF_SERVICE_URL` = `http://<pyscf-service-private-domain>:8000` (copy the private networking hostname from Railway's Settings tab)
- `PYSCF_SERVICE_TOKEN` = `<same-random-secret>`
- `PYSCF_ALLOW_FALLBACK` = `false` (forces real PySCF only; leave `true` if you want the built-in solver as backup)

5. Generate a public domain on `web` and verify `GET /api/health` shows `"engine": "pyscf"` and `"pyscf": { "reachable": true, "version": "..." }`.

When PySCF is connected, the solver automatically unlocks real spherical-harmonic `HF`, `B3LYP`, `PBE`, and `PBE0` calculations across `sto-3g`, `3-21g`, `6-31g*`, `def2-svp`, `def2-tzvp`, and `cc-pvdz` (with built-in Stuttgart-Dresden ECPs for elements Z=37 to 86 on `def2-svp` and `def2-tzvp`).

## Running Locally with Docker Compose

```bash
cp .env.example .env
# Edit .env and paste your GROQ_API_KEY (and optional PYSCF_SERVICE_TOKEN)
docker compose up --build
```

Open `http://localhost:3000`.
