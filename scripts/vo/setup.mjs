#!/usr/bin/env node
// Prepare the free voice-over toolchain in a Claude Code cloud session.
//   node scripts/vo/setup.mjs            check everything, download missing models
//   node scripts/vo/setup.mjs --soft     never fail (used by the SessionStart hook)
//   node scripts/vo/setup.mjs --pin      record revision + sha256 of downloaded models in manifest.json
// Models are vendored in models/kecil/ so a normal cloud session needs no Hugging Face access.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, MANIFEST, MODELS_DIR, readJson, writeJson, findChrome } from './lib.mjs';

const a = args();
const soft = !!a.soft;
let problems = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => { problems++; console.log(`  ✗ ${m}`); };
const warn = (m) => console.log(`  ! ${m}`);

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

function curl(url, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  execFileSync('curl', ['-fsSL', '--retry', '3', '-o', dest, url], { stdio: ['ignore', 'ignore', 'pipe'] });
}

async function ensureVoice(key, v) {
  const dir = join(MODELS_DIR, v.folder);
  const missing = Object.keys(v.files || {}).filter((f) => !existsSync(join(dir, f)));
  if (v.files && missing.length === 0) {
    const wrong = Object.entries(v.files).filter(([f, h]) => h && sha256(join(dir, f)) !== h);
    if (wrong.length) return bad(`${key}: checksum mismatch in ${wrong.map(([f]) => f).join(', ')}`);
    return ok(`${key} model ready (${v.folder}, ${v.license})`);
  }
  // Download from Hugging Face at the pinned revision (needs huggingface.co allowed).
  const rev = v.revision || 'main';
  try {
    const list = JSON.parse(execFileSync('curl', ['-fsSL', `https://huggingface.co/api/models/${v.repo}/revision/${rev}`], { encoding: 'utf8' }));
    const wanted = (list.siblings || []).map((s) => s.rfilename)
      .filter((f) => f.endsWith('.json') || f === (v.onnx || 'onnx/model_quantized.onnx') || /^(LICENSE|README\.md)$/i.test(f));
    const files = {};
    for (const f of wanted) {
      curl(`https://huggingface.co/${v.repo}/resolve/${list.sha}/${f}`, join(dir, f));
      files[f] = sha256(join(dir, f));
    }
    if (a.pin) { v.revision = list.sha; v.files = files; }
    ok(`${key} downloaded from ${v.repo}@${list.sha.slice(0, 10)} (${wanted.length} files)`);
  } catch (e) {
    bad(`${key}: model missing and Hugging Face not reachable. Allow huggingface.co (+ us.aws.cdn.hf.co) in the cloud environment, or pull the repo again.`);
  }
}

console.log('Voice-over setup');
const major = Number(process.versions.node.split('.')[0]);
major >= 20 ? ok(`Node ${process.versions.node}`) : bad(`Node ${process.versions.node} (need 20+)`);

try { await import('onnxruntime-node'); ok('onnxruntime-node (CPU) loads'); }
catch (e) { bad(`onnxruntime-node failed to load: ${e.message}`); }

const manifest = readJson(MANIFEST);
for (const [key, v] of Object.entries(manifest.voices)) await ensureVoice(key, v);
if (a.pin) { writeJson(MANIFEST, manifest); ok('manifest.json pinned'); }

// Built-in music bed + whoosh (generated in JS, licence-free). VoiceoverDemo needs them.
if (!existsSync(join(MODELS_DIR, '..', '..', 'public', 'sfx', 'pad.wav'))) {
  try { execFileSync(process.execPath, [join(dirname(new URL(import.meta.url).pathname), 'make-sfx.mjs')], { stdio: 'ignore' }); ok('SFX generated (public/sfx)'); }
  catch (e) { bad(`make-sfx failed: ${e.message}`); }
} else ok('SFX ready (public/sfx)');

// Edge TTS (optional, most natural Malay voices). Needs speech.platform.bing.com allowed.
const EDGE_VERSION = '7.4.2';
const hasEdge = () => { try { execFileSync('python3', ['-c', 'import edge_tts'], { stdio: 'ignore' }); return true; } catch { return false; } };
if (!hasEdge()) {
  try { execFileSync('python3', ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', `edge-tts==${EDGE_VERSION}`], { stdio: 'ignore' }); } catch {}
}
if (!hasEdge()) warn(`edge-tts not installed (pip install edge-tts==${EDGE_VERSION}). Kecil TTS still works.`);
else {
  let reachable = false;
  try { execFileSync('curl', ['-s', '-o', '/dev/null', '--max-time', '8', 'https://speech.platform.bing.com'], { stdio: 'ignore' }); reachable = true; } catch {}
  reachable ? ok(`Edge TTS ${EDGE_VERSION} ready (yasmin, osman)`)
    : warn('Edge TTS installed but speech.platform.bing.com is blocked. Allow it in the cloud environment, or use Kecil TTS (yati, michael).');
}

const chrome = findChrome();
chrome ? ok(`Chrome for Remotion: ${chrome}`) : bad('No local Chrome found; Remotion will try to download one (blocked in default cloud sessions).');

console.log(problems ? `\n${problems} problem(s).` : '\nAll good. Try: npm run vo -- --script voiceover/demo.json --voice yati');
if (problems && !soft) process.exit(1);
