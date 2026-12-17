import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export type PromoProps = {
  titleText: string;
  subText: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
};

// Video menegak 9:16 untuk Reels / TikTok / Shorts.
// Ubah teks dan warna di Root.tsx (defaultProps) atau minta Claude ubahkan.
export const Promo: React.FC<PromoProps> = ({
  titleText,
  subText,
  bgColor,
  textColor,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleIn = spring({ frame, fps, config: { damping: 200 } });
  const subIn = spring({ frame: frame - 18, fps, config: { damping: 200 } });
  const barWidth = interpolate(frame, [10, 40], [0, 360], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bgColor,
        justifyContent: "center",
        alignItems: "center",
        padding: 96,
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          color: textColor,
          fontSize: 120,
          fontWeight: 800,
          lineHeight: 1.1,
          textAlign: "center",
          opacity: titleIn,
          transform: `translateY(${interpolate(titleIn, [0, 1], [60, 0])}px)`,
        }}
      >
        {titleText}
      </div>
      <div
        style={{
          height: 12,
          width: barWidth,
          backgroundColor: accentColor,
          borderRadius: 6,
          margin: "48px 0",
        }}
      />
      <div
        style={{
          color: textColor,
          fontSize: 56,
          textAlign: "center",
          opacity: subIn,
          transform: `translateY(${interpolate(subIn, [0, 1], [40, 0])}px)`,
        }}
      >
        {subText}
      </div>
    </AbsoluteFill>
  );
};
