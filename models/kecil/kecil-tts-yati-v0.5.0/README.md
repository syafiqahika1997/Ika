---
license: cc-by-4.0
language:
- ms
library_name: transformers.js
pipeline_tag: text-to-speech
base_model: sahilmahendrakar/Paradee-8M-v1.3
tags:
- text-to-speech
- tts
- onnx
- transformers.js
- webgpu
- malay
- bahasa-melayu
- female-voice
- tiny
---

# Kecil-TTS Yati v0.5

A **Malay text-to-speech model with a female voice, 8.5 MB**. One ONNX file, one voice, runs in a browser tab (transformers.js, WebGPU or WASM) or on one CPU thread in Python. Nothing leaves the device.

v0.5 is Yati v0.4.1 with an **adversarially fine-tuned decoder**. The text side, the FIX H export recipe, the decoder architecture and the file size are unchanged. The discriminator warm-up + fp32 GAN stage (REVIEW.md Phase 3) is the only difference.

| | |
|---|---|
| Model file | `onnx/model_quantized.onnx`, 8.47 MB (int8 weights) |
| Parameters | 7.9 M |
| Output | 24 kHz mono |
| Language | Bahasa Melayu (Malaysia), with common English words used in Malaysian speech |
| Inputs | `input_ids` (int64 `[1,T]`) and `speed` (float32 `[1]`) |

## Quick start

```bash
pip install onnxruntime numpy huggingface_hub soundfile
pip install https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0/resolve/main/dist/kecil_tts-0.5.0-py3-none-any.whl
```
```python
import soundfile as sf
from kecil_tts import SAMPLE_RATE, KecilTTS

tts = KecilTTS.from_pretrained("Suarify/kecil-tts-yati-v0.5.0")
sf.write("hello.wav", tts("Selamat pagi, boleh saya bantu encik hari ini?"), SAMPLE_RATE)
```

## Benchmarks — measured, not felt

UTMOS22-strong at 16 kHz on a fixed 80-sentence set (40 general, 20 code-switch, 20 numbers), mean / 10th percentile:

| Model | UTMOS mean | UTMOS p10 |
|---|---|---|
| Chatterbox teacher clips (ceiling) | 3.553 | 3.162 |
| **Yati v0.5 (this model)** | **2.275** | **1.793** |
| Yati v0.4.1 | 2.158 | 1.738 |
| Michael v0.3.1 | 1.813 | 1.445 |

Full development leaderboard (80-sentence eval set, UTMOS22-strong mean / 10th percentile):

| Candidate | UTMOS mean | UTMOS p10 | Released? |
|---|---|---|---|
| Chatterbox teacher (ceiling) | 3.553 | 3.162 | — |
| **P3 → v0.5 (adversarial decoder)** | **2.275** | **1.793** | ✅ this model |
| P1 (log-F0 + voiced/unvoiced text head) | 2.180 | 1.765 | ❌ no audible gain |
| Yati v0.4.1 (baseline) | 2.158 | 1.738 | ✅ previous release |
| P2 (GTA decoder fine-tune) | 2.010 | 1.540 | ❌ worse than baseline |

The teacher ceiling is ~1.28 UTMOS above this model. "Better" here is a small, measured +0.12 over v0.4.1; in the owner's blind loudness-matched test the difference was not clearly perceptible. A Phase-4 data-expansion attempt was evaluated on 50 fresh sentences: general (2.2%) and conversational (1.9%) teacher clips met the 2.5% CER gate, but numbers (43.8%) and code-switch (10.8%) did not, so the noisy data was not used.

**Honest note:** the improvement over v0.4.1 is **+0.12 UTMOS**. In the owner's blind loudness-matched listening test the difference was **not clearly perceptible** ("the difference here is not significant"). This is a small, measured improvement, not a step change. The remaining gap to the Chatterbox teacher is large (~1.28 UTMOS); the F0 voicing problem identified in REVIEW.md (≈18% voiced dropouts) is unchanged because this release did not alter the text side.

An earlier text-side F0/UV model (Phase 1) and a GTA decoder fine-tune (Phase 2) were tested and **not released** — they did not improve the numbers or the owner's listening result. See `STATUS.md` in the training repo for the full record.

## Size, speed, offline

| | Yati v0.5 | Yati v0.4.1 |
|---|---|---|
| Model file | 8.47 MB | 8.46 MB |
| Parameters | 7.9 M | 7.9 M |
| ONNX | int8 weights, 0 float64 ops, WebGPU-patched | same |
| Inference | RM 0 — no server/API | RM 0 |
| Offline | yes (one file) | yes |

## License and credits

Code and weights: CC BY 4.0 (Creative Commons Attribution 4.0 International). `kecil_tts/lexicon_e.json` and `js/g2p/lexicon_e.json` are derived from Wiktionary data and are CC BY-SA 4.0. See `NOTICE` for all credits: Paradee-8M (Sahil Mahendrakar), Kokoro-82M (hexgrad), Chatterbox Multilingual (Resemble AI), misaki, WikiPron, g2p-id, Tatoeba and Malay Wikipedia. It is synthetic speech — please say so when you use it.

## How the training audio was made

Kecil TTS is a small student model distilled from synthetic speech. Malay sentences (Tatoeba, Malay Wikipedia and our own templates, used only as text prompts) were read aloud by Chatterbox Multilingual (Resemble AI, MIT) in a synthetic Kokoro reference voice, and for some voices converted to a second synthetic voice with Chatterbox voice conversion. No recordings of real people were used. The Resemble AI Perth watermark module was disabled in our generation environment, so the training audio may not carry the watermark. Output from Kecil TTS is synthetic speech; please disclose that to your listeners. See `NOTICE` for all credits.
