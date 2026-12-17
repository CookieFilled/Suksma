import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateAsync } from './src/quantum/worker-pool';
import { readPyscfConfig } from './src/server/pyscfClient';
import { createApiApp } from './src/server/createApiApp';

export { createApiApp };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

export async function startServer() {
  const app = createApiApp();

  // --- Vite Dev Middleware or Static Production Dist ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    const pyscfCfg = readPyscfConfig();
    console.log(
      `सूक्ष्म · Sūkṣma listening on http://localhost:${PORT} (solver: ${pyscfCfg.baseUrl ? 'pyscf-upstream' : 'builtin-ts'}, llm: gemini)`
    );
    if (!pyscfCfg.baseUrl) {
      // Pre-warm Water immediately (<40ms) and defer heavy Benzene B3LYP/6-31G* warm only when running local solver
      setTimeout(() => {
        void calculateAsync('water', 'HF', 'sto-3g').catch(() => {});
      }, 50);
      setTimeout(() => {
        void calculateAsync('benzene', 'B3LYP', '6-31g*').catch(() => {});
      }, 4500);
    }
  });
}

if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });
}
