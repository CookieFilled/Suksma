---
title: Suksma PySCF Engine
emoji: ⚛️
colorFrom: blue
colorTo: green
sdk: gradio
python_version: "3.11"
app_file: app.py
app_port: 7860
license: mit
short_description: Ab-initio PySCF Hartree-Fock and DFT engine for Suksma
---

# सूक्ष्म · Sūkṣma — PySCF Compute Engine

Companion quantum chemistry compute service for **सूक्ष्म · Sūkṣma** providing genuine `libcint`/`libxc` RHF, UHF, RKS, and UKS calculations with Stuttgart-Dresden ECP support for heavy elements (`Z=37..86`).

- **Health check:** `GET /health`
- **Single-point SCF:** `POST /calculate`
- **Benchmark batch:** `POST /benchmark`
- **Optional auth secret:** set `PYSCF_SERVICE_TOKEN` in Space Secrets to require `Authorization: Bearer <token>`.
