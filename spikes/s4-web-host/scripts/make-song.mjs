import { mkdirSync, writeFileSync } from 'node:fs';
import { demoMidi } from '../../../tools/charts/s4-demo-midi.mjs';

const outDir = new URL('../public/songs/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('jingle-bells.mid', outDir), demoMidi);
console.log(`wrote jingle-bells.mid (${demoMidi.length} bytes)`);
