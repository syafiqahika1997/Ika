#!/usr/bin/env node
// Text -> Malay voice-over (Kecil TTS, CPU, offline) + measured timing for Remotion.
//
//   node scripts/vo/generate.mjs --script voiceover/demo.json --voice yati [--speed 1] [--out public/vo/demo-yati]
//   --voice yasmin / osman runs Edge TTS instead (scripts/vo/edge.mjs).
//
// Script file:
//   { "lines": [ { "id": "s1", "text": "Shown + spoken text.", "say": "optional spoken override",
//                  "pauseAfter": 0.35, "speed": 1 } ] }
// Output (in --out):
//   voiceover.wav      full narration, 24 kHz mono
//   lines/<id>.wav     one file per line (for re-timing or swapping one line)
//   timing.json        measured start/end of every line and subtitle chunk (seconds)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  args, readJson, writeJson, loadLexicon, applyLexicon, encodeWav16, probeDuration,
  trimSilence, findPauses, splitChunks, timeChunks, MANIFEST, MODELS_DIR, ROOT,
  normalizePeak,
} from './lib.mjs';

const a = args();
if (!a.script) { console.error('Usage: --script <file.json> [--voice yasmin|osman|yati|michael] [--speed 1] [--out dir]'); process.exit(1); }
const voiceKey = a.voice || 'yati';
// Edge voices (yasmin, osman or any *Neural name) are handled by edge.mjs with the same arguments.
if (/^(yasmin|osman)$/i.test(voiceKey) || /Neural$/.test(voiceKey)) {
  const { execFileSync } = await import('node:child_process');
  try { execFileSync(process.execPath, [join(ROOT, 'scripts', 'vo', 'edge.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' }); }
  catch { console.error('Edge TTS failed (blocked network or edge-tts missing). Run npm run vo:setup, or use --voice yati / michael.'); process.exit(1); }
  process.exit(0);
}
const manifest = readJson(MANIFEST);
const v = manifest.voices[voiceKey];
if (!v) { console.error(`Unknown voice "${voiceKey}". Vendored voices: ${Object.keys(manifest.voices).join(', ')}`); process.exit(1); }
const script = readJson(a.script);
const name = a.name || a.script.replace(/^.*\//, '').replace(/\.json$/, '');
const out = a.out || join(ROOT, 'public', 'vo', `${name}-${voiceKey}`);
const baseSpeed = Number(a.speed || script.speed || 0.92); // 0.9-0.95 sounds less rushed (Kecil README)
const lexicon = loadLexicon();

const { loadTTS, createG2P, normalize, applyEffects, SAMPLE_RATE } = await import('@suarify/kecil-tts');
// Voice colour. Presets from Kecil TTS: "Warm + presence", "Small room", "Smooth the robot (try)", ...
// or a JSON knob object. Script field "effects" or --effects. "none" turns it off.
const NATURAL = { preset: 'Warm + presence', rvM: 0.07, rvD: 0.4 };
const fxArg = a.effects ?? script.effects ?? NATURAL;
const effects = fxArg === 'none' ? null : (typeof fxArg === 'string' && fxArg.trim().startsWith('{') ? JSON.parse(fxArg) : fxArg);
const tts = await loadTTS({ model: v.folder, local: true, modelRoot: MODELS_DIR + '/', device: 'cpu', dtype: v.dtype || 'q8' });
const g2p = createG2P();
const phonemeCount = (t) => g2p.phonemize(normalize(t)).replace(/[\s,.!?;:]/g, '').length || 1;

mkdirSync(join(out, 'lines'), { recursive: true });
const parts = []; const lines = []; let cursor = 0;
const lead = Number(script.leadIn ?? 0.25);
parts.push(new Float32Array(Math.round(lead * SAMPLE_RATE))); cursor = lead;

for (const line of script.lines) {
  const spoken = line.say || applyLexicon(line.text, lexicon, line.pronounce || {});
  const t0 = Date.now();
  const { audio } = await tts.speak(spoken, { speed: Number(line.speed || baseSpeed), pause: 0.18 });
  const clip = trimSilence(audio, SAMPLE_RATE);
  const dur = clip.length / SAMPLE_RATE;
  writeFileSync(join(out, 'lines', `${line.id}.wav`), encodeWav16(clip, SAMPLE_RATE));

  const chunks = splitChunks(line.text, script.maxWordsPerSubtitle || 4);
  const weights = chunks.map((c) => phonemeCount(applyLexicon(c.text, lexicon, line.pronounce || {})));
  const timed = timeChunks(chunks, weights, dur, findPauses(clip, SAMPLE_RATE));
  lines.push({
    id: line.id, text: line.text, spoken, start: +cursor.toFixed(3), end: +(cursor + dur).toFixed(3), duration: +dur.toFixed(3),
    subtitles: timed.map((c) => ({ ...c, start: +(cursor + c.start).toFixed(3), end: +(cursor + c.end).toFixed(3) })),
  });
  console.log(`  ${line.id}  ${dur.toFixed(2)}s  (${Date.now() - t0} ms)  "${spoken}"`);
  parts.push(clip); cursor += dur;
  const gap = Number(line.pauseAfter ?? script.pauseAfter ?? 0.45) * Number(a.pauseScale || 1);
  parts.push(new Float32Array(Math.round(gap * SAMPLE_RATE))); cursor += gap;
}

const total = parts.reduce((n, p) => n + p.length, 0);
const all = new Float32Array(total); let o = 0;
for (const p of parts) { all.set(p, o); o += p.length; }
const wavPath = join(out, 'voiceover.wav');
writeFileSync(wavPath, encodeWav16(normalizePeak(effects ? applyEffects(all, { sampleRate: SAMPLE_RATE, effects }) : all), SAMPLE_RATE));

// Measure the real file, not our arithmetic.
const measured = probeDuration(wavPath);
const rel = (p) => relative(join(ROOT, 'public'), p);
writeJson(join(out, 'timing.json'), {
  engine: 'kecil-tts', voice: voiceKey, model: `${v.repo}@${(v.revision || 'main').slice(0, 10)}`, license: v.license,
  speed: baseSpeed, sampleRate: SAMPLE_RATE, audio: rel(wavPath), durationSec: +measured.toFixed(3),
  lines, attribution: manifest.attribution,
});
console.log(`\nvoiceover.wav  ${measured.toFixed(2)}s measured  ->  ${relative(ROOT, out)}/timing.json`);
