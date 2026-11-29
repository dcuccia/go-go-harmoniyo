import { defineConfig } from 'vite';

// Relative base so the build can be served from the S1 host at /game/.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  resolve: { dedupe: ['three'] },
});
