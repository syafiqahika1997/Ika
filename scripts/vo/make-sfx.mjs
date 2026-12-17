#!/usr/bin/env node
// Generate licence-free audio in pure JavaScript (no downloads, no stock libraries):
//   public/sfx/whoosh.wav   short filtered-noise swoosh for scene changes
//   public/sfx/pad.wav      soft synth chord bed for quiet background music (16 s, loops)
// Swap in your own licensed music any time; the composition mixes VO, music and SFX separately.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav16, ROOT } from './lib.mjs';

const R = 48000;
const dir = join(ROOT, 'public', 'sfx'); mkdirSync(dir, { recursive: true });
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;

// Whoosh: noise through a band-pass whose centre sweeps up then down, rise-fall envelope.
{
  const n = Math.round(0.6 * R); const out = new Float32Array(n);
  let lp = 0, bp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = 500 + 3500 * Math.sin(Math.PI * t);        // centre frequency sweep
    const g = Math.tan((Math.PI * f) / R), q = 1.2;       // state-variable filter
    const x = rnd();
    const hp = (x - lp - bp / q) / (1 + g / q + g * g);
    bp += g * hp; lp += g * bp;
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 2);
    out[i] = bp * env * 0.9;
  }
  writeFileSync(join(dir, 'whoosh.wav'), encodeWav16(out, R));
}
// Pad: A-major-ish chord, soft harmonics, slow tremolo, fade in/out.
{
  const d = 16, n = d * R; const out = new Float32Array(n);
  const freqs = [110, 220, 277.18, 329.63, 440];
  for (let i = 0; i < n; i++) {
    const t = i / R; let s = 0;
    freqs.forEach((f, k) => { s += (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) / (k + 1.5); });
    const trem = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.25 * t);
    const fade = Math.min(1, t / 1.5, (d - t) / 1.5);
    out[i] = s * 0.12 * trem * fade;
  }
  writeFileSync(join(dir, 'pad.wav'), encodeWav16(out, R));
}
console.log('SFX ready in public/sfx/ (whoosh.wav, pad.wav)');
