import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'motion/react', 'lucide-react'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/three/') || id.includes('\\three\\')) return 'three-vendor';
            if (
              id.includes('/react/') ||
              id.includes('\\react\\') ||
              id.includes('/react-dom/') ||
              id.includes('\\react-dom\\')
            ) {
              return 'react-vendor';
            }
            if (
              id.includes('/gsap/') ||
              id.includes('\\gsap\\') ||
              id.includes('/lenis/') ||
              id.includes('\\lenis\\') ||
              id.includes('/motion/') ||
              id.includes('\\motion\\') ||
              id.includes('/framer-motion/') ||
              id.includes('\\framer-motion\\')
            ) {
              return 'motion-vendor';
            }
            if (id.includes('/lucide-react/') || id.includes('\\lucide-react\\')) {
              return 'icons-vendor';
            }
            return undefined;
          },
        },
      },
    },
  };
});
