import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { tripApi } from './server/dev-plugin';

// Dev: the trip API runs inside Vite at /api/* (server/api.ts). Deployed: the same handler runs in Lambda.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tripApi(env)],
    server: { port: 5190, host: true },
  };
});
