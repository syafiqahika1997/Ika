#!/usr/bin/env node
// Use a voice recording made by the user (phone voice memo, .m4a/.mp3/.wav) instead of TTS.
//   node scripts/vo/recording.mjs --audio uploads/vo.m4a --script voiceover/demo.json [--out public/vo/demo-rakaman]
// The recording is converted to WAV, and the pauses in it are matched to the script lines
// (the N-1 longest pauses, in order, become the line breaks). Produces the same timing.json
// as generate.mjs, so the same Remotion composition plays it.
// Keep company recordings out of public repos: public/vo/ is git-ignored.
import { join, relative } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, readJson, writeJson, encodeWav16, probeDuration, decodeMono, findPauses, speechBounds, splitChunks, timeChunks, ROOT } from './lib.mjs';

const a = args();
if (!a.audio || !a.script) { console.error('Usage: --audio <file> --script <file.json> [--out dir]'); process.exit(1); }
const script = readJson(a.script);
const name = a.script.replace(/^.*\//, '').replace(/\.json$/, '');
const out = a.out || join(ROOT, 'public', 'vo', `${name}-rakaman`);
mkdirSync(out, { recursive: true });
const wav = join(out, 'voiceover.wav');
// Light clean-up in JS (Remotion's bundled ffmpeg has no audio filters):
// mono 48 kHz, 80 Hz high-pass for rumble, speech RMS to about -18 dBFS, peaks kept under -1.5 dBFS.
{
  const R = 48000; const x = decodeMono(a.audio, R);
  const rc = 1 / (2 * Math.PI * 80), dt = 1 / R, al = rc / (rc + dt);
  const y = new Float32Array(x.length); let px = 0, py = 0;
  for (let i = 0; i < x.length; i++) { py = al * (py + x[i] - px); px = x[i]; y[i] = py; }
  let ss = 0, n = 0, peak = 0;
  for (const v of y) { const av = Math.abs(v); if (av > 0.01) { ss += v * v; n++; } if (av > peak) peak = av; }
  const rms = Math.sqrt(ss / Math.max(1, n)) || 1e-4;
  const gain = Math.min(10 ** (-18 / 20) / rms, 10 ** (-1.5 / 20) / Math.max(peak, 1e-4));
  for (let i = 0; i < y.length; i++) y[i] *= gain;
  writeFileSync(wav, encodeWav16(y, R));
}
const rate = 16000;
const samples = decodeMono(wav, rate);
const total = probeDuration(wav);
const n = script.lines.length;
const pauses = findPauses(samples, rate, 250);
const breaks = pauses.slice().sort((x, y) => (y.end - y.start) - (x.end - x.start)).slice(0, n - 1).sort((x, y) => x.start - y.start);
if (breaks.length < n - 1) console.warn(`! Found ${breaks.length} clear pauses for ${n} lines. Timing of later lines is approximate; pause a little between lines when recording.`);
const bounds = speechBounds(samples, rate);
const lines = []; let start = bounds.start;
for (let i = 0; i < n; i++) {
  const end = i < breaks.length ? breaks[i].start : (i === n - 1 ? bounds.end : start + (bounds.end - start) / (n - i));
  const line = script.lines[i];
  const chunks = splitChunks(line.text, script.maxWordsPerSubtitle || 4);
  const weights = chunks.map((c) => c.text.replace(/\s/g, '').length);
  const seg = samples.slice(Math.round(start * rate), Math.round(end * rate));
  const timed = timeChunks(chunks, weights, end - start, findPauses(seg, rate));
  lines.push({ id: line.id, text: line.text, start: +start.toFixed(3), end: +end.toFixed(3), duration: +(end - start).toFixed(3),
    subtitles: timed.map((c) => ({ ...c, start: +(start + c.start).toFixed(3), end: +(start + c.end).toFixed(3) })) });
  start = i < breaks.length ? breaks[i].end : end;
}
writeJson(join(out, 'timing.json'), { engine: 'recording', voice: 'user', sampleRate: 48000, audio: relative(join(ROOT, 'public'), wav), durationSec: +total.toFixed(3), lines });
console.log(`Recording ${total.toFixed(2)}s, ${lines.length} lines -> ${relative(ROOT, out)}/timing.json`);
for (const l of lines) console.log(`  ${l.id} ${l.start.toFixed(2)}–${l.end.toFixed(2)}s  ${l.text}`);
