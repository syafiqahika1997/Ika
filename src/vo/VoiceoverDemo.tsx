import React from "react";
import {
  AbsoluteFill,
  Audio,
  CalculateMetadataFunction,
  Easing,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { z } from "zod";
import type { VoLine, VoTiming } from "./timing";

// Everything is timed from timing.json, which holds MEASURED audio times.
// Change the script, regenerate the voice-over, and the video re-times itself.
export const voDemoSchema = z.object({
  timingFile: z.string(),
  voVolume: z.number().min(0).max(2),
  musicFile: z.string(), // "" for none
  musicVolume: z.number().min(0).max(1),
  duckTo: z.number().min(0).max(1), // music level while someone speaks, relative to musicVolume
  sfxFile: z.string(), // "" for none
  sfxVolume: z.number().min(0).max(1),
  showSubtitles: z.boolean(),
  tailSec: z.number().min(0).max(5),
});
type Props = z.infer<typeof voDemoSchema> & { timing?: VoTiming };

export const calculateVoMetadata: CalculateMetadataFunction<Props> = async ({ props }) => {
  const res = await fetch(staticFile(props.timingFile));
  const timing = (await res.json()) as VoTiming;
  const fps = 30;
  return {
    fps,
    durationInFrames: Math.ceil((timing.durationSec + props.tailSec) * fps),
    props: { ...props, timing },
  };
};

// ---- fonts (Poppins, OFL, vendored in public/fonts) ----
const fontHandle = delayRender("fonts");
Promise.all(
  [
    ["Poppins-Medium.ttf", "500"],
    ["Poppins-Bold.ttf", "700"],
    ["Poppins-ExtraBold.ttf", "800"],
  ].map(([f, w]) =>
    new FontFace("Poppins", `url(${staticFile(`fonts/${f}`)})`, { weight: w })
      .load()
      .then((ff) => document.fonts.add(ff)),
  ),
).finally(() => continueRender(fontHandle));

const PALETTE = [
  { bg: "#14213D", fg: "#FFFFFF", accent: "#FCA311" },
  { bg: "#FCA311", fg: "#14213D", accent: "#FFFFFF" },
  { bg: "#E5E5E5", fg: "#14213D", accent: "#E4572E" },
  { bg: "#E4572E", fg: "#FFFFFF", accent: "#14213D" },
];
const EASE = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Words reveal in step with the narration: each subtitle chunk's words appear
// when that chunk starts being spoken (times from real audio).
const SceneType: React.FC<{ line: VoLine; index: number }> = ({ line, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps + line.start; // absolute seconds
  const pal = PALETTE[index % PALETTE.length];
  const words: { w: string; at: number }[] = [];
  for (const c of line.subtitles) {
    const ws = c.text.split(/\s+/);
    ws.forEach((w, i) => words.push({ w, at: c.start + ((c.end - c.start) * i) / ws.length }));
  }
  // Motion graphic: a ring that fills with the line's spoken progress.
  const progress = interpolate(t, [line.start, line.end], [0, 1], clamp);
  const ringIn = interpolate(frame, [0, 18], [0, 1], { ...clamp, easing: EASE });
  const R = 150;
  const C = 2 * Math.PI * R;
  return (
    <AbsoluteFill style={{ backgroundColor: pal.bg }}>
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        <circle
          cx={860}
          cy={380}
          r={R}
          fill="none"
          stroke={pal.accent}
          strokeOpacity={0.25}
          strokeWidth={28}
          transform={`scale(${ringIn})`}
          style={{ transformOrigin: "860px 380px" }}
        />
        <circle
          cx={860}
          cy={380}
          r={R}
          fill="none"
          stroke={pal.accent}
          strokeWidth={28}
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
          transform="rotate(-90 860 380)"
        />
        <rect
          x={96}
          y={1270}
          height={14}
          rx={7}
          width={interpolate(frame, [4, 30], [0, 300], { ...clamp, easing: EASE })}
          fill={pal.accent}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 160,
          top: 620,
          display: "flex",
          flexWrap: "wrap",
          columnGap: 26,
          rowGap: 4,
          fontFamily: "Poppins",
          fontWeight: 800,
          fontSize: 112,
          lineHeight: 1.08,
          letterSpacing: -3,
          color: pal.fg,
        }}
      >
        {words.map(({ w, at }, i) => {
          const p = interpolate(t, [at - 0.05, at + 0.3], [0, 1], { ...clamp, easing: EASE });
          return (
            <span key={i} style={{ display: "inline-block", overflow: "hidden", paddingBottom: "0.22em", marginBottom: "-0.22em" }}>
              <span
                style={{
                  display: "inline-block",
                  transform: `translateY(${(1 - p) * 100}%)`,
                  opacity: p,
                }}
              >
                {w}
              </span>
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// Subtitles: one chunk at a time, inside the platform safe area (bottom ~20% kept clear).
const Subtitles: React.FC<{ timing: VoTiming }> = ({ timing }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const chunk = timing.lines.flatMap((l) => l.subtitles).find((c) => t >= c.start && t < c.end + 0.08);
  if (!chunk) return null;
  const p = interpolate(t, [chunk.start, chunk.start + 0.15], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 430 }}>
      <div
        style={{
          fontFamily: "Poppins",
          fontWeight: 700,
          fontSize: 50,
          color: "#FFFFFF",
          background: "rgba(10,10,20,0.78)",
          padding: "14px 28px",
          borderRadius: 14,
          maxWidth: 820,
          textAlign: "center",
          opacity: p,
          transform: `translateY(${(1 - p) * 10}px)`,
        }}
      >
        {chunk.text}
      </div>
    </AbsoluteFill>
  );
};

export const VoiceoverDemo: React.FC<Props> = (props) => {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const timing = props.timing;
  if (!timing) return null;
  const t = frame / fps;
  // Music ducks while any line is being spoken.
  const speaking = timing.lines.some((l) => t >= l.start - 0.15 && t <= l.end + 0.15);
  const scenes = timing.lines.map((l, i) => {
    const from = i === 0 ? 0 : Math.round(l.start * fps) - 6; // cut just before the line starts
    const next = timing.lines[i + 1];
    const to = next ? Math.round(next.start * fps) - 6 : Math.ceil((timing.durationSec + props.tailSec) * fps);
    return { l, i, from, dur: Math.max(1, to - from) };
  });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {scenes.map(({ l, i, from, dur }) => (
        <Sequence key={l.id} from={from} durationInFrames={dur}>
          <SceneType line={{ ...l, start: from / fps }} index={i} />
        </Sequence>
      ))}
      {props.showSubtitles && <Subtitles timing={timing} />}

      {/* Three independent audio tracks: voice-over, music, SFX */}
      <Audio src={staticFile(timing.audio)} volume={props.voVolume} />
      {props.musicFile && (
        <Audio
          src={staticFile(props.musicFile)}
          loop
          volume={() => props.musicVolume * (speaking ? props.duckTo : 1)}
        />
      )}
      {props.sfxFile &&
        scenes.slice(1).map(({ l, from }) => (
          <Sequence key={`sfx-${l.id}`} from={Math.max(0, from - 4)} durationInFrames={30}>
            <Audio src={staticFile(props.sfxFile)} volume={props.sfxVolume} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};
