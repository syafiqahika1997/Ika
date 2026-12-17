#!/usr/bin/env node
// Flag words Kecil TTS may mispronounce, before spending time on a render.
//   node scripts/vo/check-pronunciation.mjs --script voiceover/demo.json [--audio --voice yati]
// Flags: brand terms (shows the respelling used), ALL-CAPS words (read letter by letter),
// words not in the Malay/English lexicons (rule-based guess), numbers (normalised to words).
// With --audio it also renders each flagged term in a short carrier sentence to
// public/vo/_checks/ so you can listen and fix scripts/vo/pronunciation.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { args, readJson, loadLexicon, applyLexicon, encodeWav16, trimSilence, MANIFEST, MODELS_DIR, ROOT } from './lib.mjs';

const a = args();
const { createG2P, normalize } = await import('@suarify/kecil-tts');
const g2p = createG2P();
const lexicon = loadLexicon();
const texts = a.script ? readJson(a.script).lines.map((l) => ({ id: l.id, text: l.text, pronounce: l.pronounce || {}, say: l.say })) : [{ id: 'arg', text: a._.join(' '), pronounce: {} }];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const flags = new Map();
for (const { id, text, pronounce, say } of texts) {
  for (const { term, say: s } of lexicon) if (new RegExp(`(?<![\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(text)) flags.set(term, { kind: 'brand', say: s, lines: [id] });
  const spoken = say || applyLexicon(text, lexicon, pronounce);
  if (/\d/.test(spoken)) flags.set(`${id}:numbers`, { kind: 'number', say: normalize(spoken), lines: [id] });
  for (const tok of spoken.match(/[A-Za-zé']+/g) || []) {
    const w = tok.toLowerCase();
    if (tok.length >= 2 && tok === tok.toUpperCase() && !has(g2p.lexX, w)) flags.set(tok, { kind: 'all-caps (spelled letter by letter)', lines: [id] });
    else if (!has(g2p.lexE, w) && !has(g2p.lexX, w) && !has(g2p.lexEn, w) && /[qvx]|([bcdfghjklmnpqrstvwxyz])\1/.test(w)) flags.set(tok, { kind: 'unusual spelling (rule-based guess)', lines: [id] });
  }
}

if (!flags.size) { console.log('No pronunciation risks found.'); process.exit(0); }
console.log('Check these before rendering:\n');
for (const [term, f] of flags) {
  const said = f.say || term;
  console.log(`- ${term}  [${f.kind}]  lines: ${f.lines.join(',')}\n    reads as: "${said}"   phonemes: /${g2p.phonemize(normalize(said))}/`);
}
console.log('\nFix by adding to scripts/vo/pronunciation.json → terms: { "Term": "respelling" }, or per line with "pronounce" or "say".');

if (a.audio) {
  const v = readJson(MANIFEST).voices[a.voice || 'yati'];
  const { loadTTS, SAMPLE_RATE } = await import('@suarify/kecil-tts');
  const tts = await loadTTS({ model: v.folder, local: true, modelRoot: MODELS_DIR + '/', device: 'cpu', dtype: v.dtype || 'q8' });
  const dir = join(ROOT, 'public', 'vo', '_checks'); mkdirSync(dir, { recursive: true });
  for (const [term, f] of flags) {
    const said = f.say || term;
    const { audio } = await tts.speak(`Ini ${said}.`, {});
    const file = join(dir, `${term.replace(/[^\p{L}\p{N}]+/gu, '_')}.wav`);
    writeFileSync(file, encodeWav16(trimSilence(audio, SAMPLE_RATE), SAMPLE_RATE));
    console.log(`  ♪ ${file.replace(ROOT + '/', '')}`);
  }
}
