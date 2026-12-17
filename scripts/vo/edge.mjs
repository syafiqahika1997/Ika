#!/usr/bin/env node
// OPTIONAL multilingual fallback: Microsoft Edge "Read aloud" voices via the edge-tts project.
//   pip install edge-tts==7.4.2   (npm run vo:setup does this)
//   npm run vo:edge -- --script voiceover/demo.json --voice yasmin   (perempuan, ms-MY-YasminNeural)
//   npm run vo:edge -- --script voiceover/demo.json --voice osman    (lelaki, ms-MY-OsmanNeural)
//   Any other Edge voice name works too, e.g. --voice en-US-AvaNeural.
// Caveats (read before using for a client or company video):
//   * It calls an unofficial endpoint (speech.platform.bing.com). There is no API key, no SLA and
//     no licence grant for commercial use; it can stop working at any time.
//   * Default Claude Code cloud sessions block that host. Allow it in the cloud environment first.
//     edge_tts_run.py makes edge-tts trust the cloud proxy's CA bundle (tested 2026-12-17).
//   * Text is sent to Microsoft. Do not use it for confidential scripts.
// Produces the same timing.json as generate.mjs.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { args, readJson, writeJson, loadLexicon, applyLexicon, ffmpeg, probeDuration, decodeMono, trimSilence, findPauses, splitChunks, timeChunks, encodeWav16, normalizePeak, ROOT } from './lib.mjs';
import { writeFileSync } from 'node:fs';

const a = args();
const ALIASES = { yasmin: 'ms-MY-YasminNeural', osman: 'ms-MY-OsmanNeural' };
const short = (a.voice || 'yasmin').toLowerCase();
const voice = ALIASES[short] || a.voice;
const tag = ALIASES[short] ? short : voice;
const script = readJson(a.script);
const name = a.script.replace(/^.*\//, '').replace(/\.json$/, '');
const out = a.out || join(ROOT, 'public', 'vo', `${name}-${tag}`);
const lexicon = loadLexicon('edge');
const rate = 24000;
mkdirSync(join(out, 'lines'), { recursive: true });
const parts = [new Float32Array(Math.round(0.25 * rate))]; let cursor = 0.25; const lines = [];
for (const line of script.lines) {
  const spoken = line.sayEdge || line.say || applyLexicon(line.text, lexicon, line.pronounceEdge || {});
  const mp3 = join(out, 'lines', `${line.id}.mp3`);
  execFileSync('python3', [join(ROOT, 'scripts', 'vo', 'edge_tts_run.py'), '--voice', voice, '--text', spoken, '--write-media', mp3, ...(a.rate ? ['--rate', a.rate] : [])], { stdio: ['ignore', 'ignore', 'inherit'] });
  const clip = trimSilence(decodeMono(mp3, rate), rate);
  const dur = clip.length / rate;
  const chunks = splitChunks(line.text, script.maxWordsPerSubtitle || 4);
  const timed = timeChunks(chunks, chunks.map((c) => c.text.length), dur, findPauses(clip, rate));
  lines.push({ id: line.id, text: line.text, spoken, start: +cursor.toFixed(3), end: +(cursor + dur).toFixed(3), duration: +dur.toFixed(3),
    subtitles: timed.map((c) => ({ ...c, start: +(cursor + c.start).toFixed(3), end: +(cursor + c.end).toFixed(3) })) });
  parts.push(clip); cursor += dur;
  const gap = Number(line.pauseAfter ?? 0.35); parts.push(new Float32Array(Math.round(gap * rate))); cursor += gap;
  console.log(`  ${line.id} ${dur.toFixed(2)}s  ${spoken}`);
}
const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
const wav = join(out, 'voiceover.wav'); writeFileSync(wav, encodeWav16(normalizePeak(all), rate));
const measured = probeDuration(wav);
writeJson(join(out, 'timing.json'), { engine: 'edge-tts', voice, sampleRate: rate, audio: relative(join(ROOT, 'public'), wav), durationSec: +measured.toFixed(3), lines,
  attribution: 'Voice: Microsoft Edge online TTS via edge-tts (unofficial, LGPL-3.0 client). Check terms before commercial use.' });
console.log(`voiceover.wav ${measured.toFixed(2)}s measured`);
