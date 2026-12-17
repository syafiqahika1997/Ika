---
name: voiceover
description: Use when a video needs a voice-over, narration, subtitles timed to speech, a user's own voice recording, or a male/female Malay AI voice. Free, no API key (Edge TTS natural voices yasmin/osman, Kecil TTS offline voices yati/michael), works in Claude Code cloud sessions from the phone. Also covers mixing VO, music and SFX separately.
---

# Voice-over (suara latar)

The user is a beginner on a phone. Reply in simple Bahasa Melayu. Never use a paid voice service without asking first.

## Engines (in this order)
1. **Edge TTS** (default, most natural Malay): `yasmin` = perempuan, `osman` = lelaki (Microsoft `ms-MY-YasminNeural` / `ms-MY-OsmanNeural`; any other Edge voice name works for other languages). Free, no key. Needs `speech.platform.bing.com` allowed in the cloud environment; `npm run vo:setup` installs `edge-tts==7.4.2` and says if the host is blocked.
   Caveats to tell the user once: unofficial service with no SLA and no clear commercial licence, the script text is sent to Microsoft. Do not use it for confidential scripts. For paid client work, offer Kecil TTS or the user's own recording.
2. **Kecil TTS** (fallback: offline, clear licence, works with no network). Voices vendored in `models/kecil/`: `yati` = perempuan, `michael` = lelaki. CPU only. Licence CC BY 4.0: keep the attribution line (see Licences). Use it automatically if Edge fails, and tell the user which voice was used.
3. **User's own recording** (best for trust and brand). Ask them to record in a quiet room with a phone voice memo, pause ~1 second between lines, and upload it.

## Workflow
1. Write the script as `voiceover/<name>.json` (see `voiceover/demo.json`). Short lines, one idea each. About 2.5 words per second, so 15 s ≈ 35 words.
2. Check pronunciation BEFORE generating:
   `npm run vo:check -- --script voiceover/<name>.json` (add `--audio --voice yati` to render each risky word to `public/vo/_checks/`).
   Fix brand names in `scripts/vo/pronunciation.json` (global) or per line with `"pronounce": {"Term": "respelling"}` or `"say": "..."`. These respellings are for Kecil. Edge reads the original text; give it its own with `"edge": "..."` on a term, or `"sayEdge"` / `"pronounceEdge"` on a line.
   Respelling tips (rule-based G2P): a mid-word `e` is read as schwa; split with a hyphen to get /e/ (`Ze-ki`); `Ey` gives /ej/ (`Es Ey-sya` for "S Asia"); ALL-CAPS words are spelled letter by letter.
3. Generate: `npm run vo -- --script voiceover/<name>.json --voice yasmin` (or `osman`, `yati`, `michael`). Output in `public/vo/<name>-<voice>/`: `voiceover.wav`, `lines/*.wav`, `timing.json`.
   Recording instead: `npm run vo:record -- --audio <file> --script voiceover/<name>.json`.
4. Timing is MEASURED: `timing.json` has the real start/end of every line (from the audio samples, total checked with ffprobe). Never hard-code scene lengths for narrated videos; read them from `timing.json` (see `src/vo/VoiceoverDemo.tsx`: `calculateMetadata` sets the duration, scenes start at each line, words reveal at their subtitle time).
5. Subtitles: chunks of up to 4 words. Boundaries at punctuation snap to real pauses in the audio (`source: "pause"`); others are split by phoneme weight (`source: "phoneme-weight"`, accurate to about ±150 ms). Tell the user this is not word-level forced alignment. For typography-led videos where the same words are already big on screen, suggest turning subtitles off (`showSubtitles: false`).
6. Mix: `VoiceoverDemo` props `voVolume`, `musicFile`/`musicVolume`/`duckTo` (music drops while someone speaks), `sfxFile`/`sfxVolume`. `npm run vo:sfx` makes licence-free `public/sfx/whoosh.wav` and `pad.wav`.
7. Render: `npx remotion render VoiceoverDemo videos/<name>.mp4 --props='{"timingFile":"vo/<name>-yasmin/timing.json", ...}'`. `remotion.config.ts` already points Remotion at the container's Chromium.
8. Listen-check: you cannot hear audio. Check `timing.json` durations, look at still frames, and ask the user to listen to the preview before the final render.

## Rules
- Talking-head or interview footage: keep the speaker's own audio. Add narration only if the user asks to replace or add it.
- Do not commit company recordings, scripts for unpublished campaigns or rendered videos to a public repo. `public/vo/` and `public/sfx/` are git-ignored. Deliver files through the project files / Drive.
- Do not invent facts in the script. Disclose synthetic voices when the platform or client requires it.
- If `npm run vo:setup` reports missing models, run `git pull`; models live in the repo so no Hugging Face access is needed. If a model must be re-downloaded, `huggingface.co` and `us.aws.cdn.hf.co` (where Hugging Face redirects model files) must be allowed in the cloud environment.
- Edge TTS in the cloud: `scripts/vo/edge_tts_run.py` makes edge-tts trust the cloud proxy certificate (edge-tts pins its own CA list). If Edge is blocked, point the user to the README section "Sediakan cloud environment" and use Kecil meanwhile.

## Licences
Edge TTS: no attribution line, but no licence grant either (see caveats above). The `edge-tts` client is LGPL-3.0.

Kecil TTS (keep in the video description or credits):
"Voice: Kecil TTS by Suarify, CC BY 4.0." Package `@suarify/kecil-tts` is Apache-2.0; its Malay G2P lexicon is CC BY-SA 4.0 (Wiktionary). Model lineage: Paradee-8M (Apache-2.0), Kokoro-82M (Apache-2.0), Chatterbox (MIT). Details in `models/kecil/NOTICE.md`.
