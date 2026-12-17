// Shared helpers for the voice-over scripts. Node 20+, no GPU, no API keys.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MODELS_DIR = join(ROOT, 'models', 'kecil');
export const MANIFEST = join(MODELS_DIR, 'manifest.json');
export const LEXICON = join(ROOT, 'scripts', 'vo', 'pronunciation.json');

export function readJson(p) { return JSON.parse(readFileSync(p, 'utf8')); }
export function writeJson(p, v) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(v, null, 2) + '\n'); }

// Tiny argv parser: --key value, --flag
export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) out[k] = true; else { out[k] = v; i++; }
    } else out._.push(a);
  }
  return out;
}

// ---- Pronunciation: display text stays as written, TTS text gets respellings ----
// engine 'kecil' (default) uses "say"; engine 'edge' uses only "edge" respellings, because Edge's
// neural voices already read English words and acronyms correctly and Kecil respellings can sound odd.
export function loadLexicon(engine = 'kecil') {
  if (!existsSync(LEXICON)) return [];
  const lex = readJson(LEXICON);
  return Object.entries(lex.terms || {})
    .map(([term, v]) => ({ term, say: engine === 'edge' ? (typeof v === 'string' ? undefined : v.edge) : (typeof v === 'string' ? v : v.say), note: v.note }))
    .filter((e) => e.say)
    .sort((a, b) => b.term.length - a.term.length);
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function applyLexicon(text, lexicon, lineOverrides = {}) {
  let out = text;
  for (const { term, say } of [...Object.entries(lineOverrides).map(([term, say]) => ({ term, say })), ...lexicon]) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(term)}(?![\\p{L}\\p{N}])`, 'gu'), say);
  }
  return out;
}

// ---- WAV (16-bit PCM mono) ----
export function encodeWav16(samples, sampleRate) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

// ---- Bundled ffmpeg/ffprobe from Remotion (portable, no system install) ----
function remotionBin(tool, a) {
  return execFileSync('npx', ['--no-install', 'remotion', tool, ...a], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}
export function ffmpeg(a) { return remotionBin('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]); }
// Measured duration of a real file, in seconds (ffprobe, not an estimate).
export function probeDuration(file) {
  const out = remotionBin('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(out.trim());
}
// Decode any audio file (m4a, mp3, wav, ...) to mono float samples at `rate`.
// Remotion's ffmpeg is a minimal build (no raw f32 muxer, no audio filters), so go via a 16-bit WAV.
export function decodeMono(file, rate = 24000) {
  const tmp = join(tmpdir(), `vo-decode-${process.pid}-${Date.now()}.wav`);
  ffmpeg(['-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', tmp]);
  const buf = readFileSync(tmp); rmSync(tmp, { force: true });
  return readWav16(buf).samples;
}
// Minimal PCM16 WAV reader (finds the 'data' chunk).
export function readWav16(buf) {
  let p = 12, rate = 0, ch = 1;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') { ch = buf.readUInt16LE(p + 10); rate = buf.readUInt32LE(p + 12); }
    if (id === 'data') {
      const n = Math.floor(size / 2 / ch); const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(p + 8 + i * 2 * ch) / 32768;
      return { samples: out, sampleRate: rate };
    }
    p += 8 + size + (size % 2);
  }
  throw new Error('No PCM data in WAV');
}

// ---- Signal analysis on real samples ----
// RMS envelope in 10 ms frames.
export function envelope(samples, rate, frameMs = 10) {
  const hop = Math.round((rate * frameMs) / 1000);
  const env = [];
  for (let i = 0; i < samples.length; i += hop) {
    let s = 0; const end = Math.min(samples.length, i + hop);
    for (let j = i; j < end; j++) s += samples[j] * samples[j];
    env.push(Math.sqrt(s / Math.max(1, end - i)));
  }
  return { env, hop };
}
function threshold(env) {
  const peak = env.reduce((m, v) => Math.max(m, v), 0);
  return Math.max(peak * 0.03, 0.003); // about -30 dB under the peak
}
// First and last moment of sound, in seconds.
export function speechBounds(samples, rate) {
  const { env, hop } = envelope(samples, rate);
  const t = threshold(env);
  const a = env.findIndex((v) => v > t); if (a < 0) return { start: 0, end: samples.length / rate };
  let b = env.length - 1; while (b > a && env[b] <= t) b--;
  return { start: (a * hop) / rate, end: Math.min(samples.length, (b + 1) * hop) / rate };
}
// Trim leading/trailing silence, keeping a small pad.
export function trimSilence(samples, rate, padMs = 40) {
  const { env, hop } = envelope(samples, rate);
  const t = threshold(env);
  let a = env.findIndex((v) => v > t); if (a < 0) return samples;
  let b = env.length - 1; while (b > a && env[b] <= t) b--;
  const pad = Math.round((rate * padMs) / 1000);
  return samples.slice(Math.max(0, a * hop - pad), Math.min(samples.length, (b + 1) * hop + pad));
}
// Pauses inside speech: [{start,end}] in seconds, at least minMs long.
export function findPauses(samples, rate, minMs = 120) {
  const { env, hop } = envelope(samples, rate);
  const t = threshold(env);
  const out = []; let s = -1;
  for (let i = 0; i < env.length; i++) {
    const quiet = env[i] <= t;
    if (quiet && s < 0) s = i;
    if ((!quiet || i === env.length - 1) && s >= 0) {
      const e = quiet ? i + 1 : i;
      if (((e - s) * hop * 1000) / rate >= minMs && s > 0 && e < env.length) out.push({ start: (s * hop) / rate, end: (e * hop) / rate });
      s = -1;
    }
  }
  return out;
}

// ---- Subtitle chunks: split display text at punctuation, max N words ----
export function splitChunks(text, maxWords = 4) {
  const parts = text.split(/(?<=[,;:.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    const w = p.split(/\s+/);
    const n = Math.ceil(w.length / maxWords);
    const size = Math.ceil(w.length / n);
    for (let i = 0; i < w.length; i += size) out.push({ text: w.slice(i, i + size).join(' '), endsAtPunct: i + size >= w.length });
  }
  return out;
}

// Time chunks inside one spoken line from the real audio:
// boundaries that sit on punctuation snap to a detected pause; the rest split by phoneme weight.
export function timeChunks(chunks, weights, durationSec, pauses) {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const res = []; let t = 0; let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    acc += weights[i];
    let end = i === chunks.length - 1 ? durationSec : (acc / total) * durationSec;
    let snapped = false;
    if (i < chunks.length - 1 && chunks[i].endsAtPunct && pauses.length) {
      const near = pauses.map((p) => ({ p, d: Math.abs((p.start + p.end) / 2 - end) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 0.6) { end = (near.p.start + near.p.end) / 2; snapped = true; }
    }
    res.push({ text: chunks[i].text, start: +t.toFixed(3), end: +end.toFixed(3), source: snapped ? 'pause' : 'phoneme-weight' });
    t = end;
  }
  return res;
}

// Remotion needs a Chrome. Its own download host is blocked in default cloud sessions,
// so prefer the browser that ships in the container.
export function findChrome() {
  const c = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'];
  try {
    const found = execFileSync('bash', ['-lc', 'ls -d /opt/pw-browsers/chromium-*/chrome-linux64/chrome 2>/dev/null | sort -V | tail -1'], { encoding: 'utf8' }).trim();
    if (found) c.unshift(found);
  } catch {}
  return c.find((p) => existsSync(p)) || null;
}

// Scale so the loudest sample sits at `target` (0.89 ≈ -1 dBFS). TTS models output quiet audio
// (peaks around -10 to -14 dBFS), which sounds weak next to music on a phone speaker.
export function normalizePeak(samples, target = 0.89) {
  let peak = 0; for (const v of samples) peak = Math.max(peak, Math.abs(v));
  if (peak < 1e-4) return samples;
  const g = target / peak; const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * g;
  return out;
}
