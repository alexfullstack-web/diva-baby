import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Demonstração sem backend: a "API" é simulada no navegador (src/mock). Nada de proxy.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: true }, // abre no celular pela rede local: http://IP-DO-PC:5173
  build: {
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/react') ? 'react' : undefined) } },
  },
});
