import { defineConfig } from 'vite';

// Relative base so the build can be served from the S1 host at /game/. Allow sources from the
// sibling spikes, the HGP workspace and docs/design (shared pitch-class palette tokens).
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  resolve: { dedupe: ['three'] },
  server: { fs: { allow: ['..', '../../docs/design', '../../packages/hgp'] } },
});
