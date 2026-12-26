# Quantum Fact-Checker (Companion Peer for Sūkṣma)

Standalone, zero-dependency static site ready to deploy on a second origin (Netlify / Vercel / GitHub Pages) as a real cross-origin consumer of Sūkṣma's public MCP oracle (`POST /api/mcp`).

## What it does
1. Parses molecule, method/basis, and claimed energy (`Ha`) / dipole (`D`) from pasted AI chatbot text.
2. Calls `https://suksma-alpha.vercel.app/api/mcp` (`verify_molecule_properties`) cross-origin with `MCP-Protocol-Version: 2025-06-18`.
3. Fetches `/.well-known/suksma-oracle-key.json` and verifies Ed25519 receipts directly in the browser via Web Crypto (`crypto.subtle.verify`).
4. Prints `REFUTED` / `VERIFIED` with exact deltas.

## Live second origin
Deployed on Vercel at `https://quantum-factcheck-tau.vercel.app/` (Root Directory `companion-verifier`, static `vercel.json`) and registered in Sūkṣma's `public/agent-manifest.json` `allowed_peers`. Also embeds `<suksma-receipt-badge>` from `https://suksma-alpha.vercel.app/embed/verify-receipt.js` cross-origin.
