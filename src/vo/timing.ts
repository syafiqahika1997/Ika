// Shape of public/vo/<name>/timing.json written by scripts/vo/*.mjs
export type SubtitleChunk = { text: string; start: number; end: number; source?: string };
export type VoLine = {
  id: string;
  text: string;
  spoken?: string;
  start: number;
  end: number;
  duration: number;
  subtitles: SubtitleChunk[];
};
export type VoTiming = {
  engine: string;
  voice: string;
  audio: string; // path inside public/
  durationSec: number; // measured with ffprobe
  lines: VoLine[];
  attribution?: string;
};
