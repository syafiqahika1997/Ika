# Kecil TTS voices (vendored)

These ONNX voice models are copied from Hugging Face so that Claude Code cloud sessions
(which block huggingface.co by default) can make voice-overs offline. Exact repo revisions
and SHA-256 checksums are pinned in `manifest.json`.

| Voice | Model | Licence |
|---|---|---|
| yati (female) | Suarify/kecil-tts-yati-v0.5.0 | CC BY 4.0 |
| michael (male) | Suarify/kecil-tts-michael-v0.3.1 | CC BY 4.0 |

**Required attribution when you publish audio made with these voices:**
"Voice: Kecil TTS by Suarify (https://github.com/suarify/kecil-tts-js), CC BY 4.0."

CC BY 4.0 allows commercial use, sharing and adaptation with attribution.
Upstream notes: base model sahilmahendrakar/Paradee-8M-v1.3 (Apache-2.0), built on Kokoro-82M
(hexgrad, Apache-2.0) and Chatterbox Multilingual (Resemble AI, MIT).
The `@suarify/kecil-tts` npm package is Apache-2.0. Its embedded Malay G2P lexicon is
derived from Wiktionary, CC BY-SA 4.0.

Known limits (from the upstream README): not studio grade; names, acronyms and English words
can be mispronounced (use scripts/vo/pronunciation.json); no emotion control; disclose
synthetic speech where required.
