---
name: buat-video
description: Use whenever the user asks to make, change or render a video in this repo. Covers the 9:16 Promo video, editing text and colours, rendering to the videos/ folder and committing it.
---

# Buat video (aliran kerja asas)

The user is a beginner working from a phone. Reply in simple Bahasa Melayu, short sentences, no jargon.

## Where things are
- `src/Promo.tsx` is the vertical 9:16 video (1080x1920, 5 seconds, 30 fps).
- `src/Root.tsx` registers it as composition id `Promo`. Its text and colours live in `defaultProps`.
- `.claude/skills/brand-saya/SKILL.md` holds the user's brand (colours, font, tone). Read it first and follow it.

## Workflow
1. Read `brand-saya` and use those colours and that tone when present.
2. Make ONE change at a time (text, colour, timing). Edit `src/Root.tsx` defaultProps for simple changes, `src/Promo.tsx` for layout or animation.
3. Render with:
   `npx remotion render Promo videos/<short-name>.mp4`
4. Keep videos short (under 20 seconds) so files stay small. GitHub rejects files over 100MB.
5. Commit the mp4 on the current branch and push it. Tell the user the file path and that they can open it from the GitHub app, then download.
6. If something fails, say what failed in one simple sentence and suggest one fix.

## Do not
- Do not install extra tools unless the user asks.
- Do not delete the user's brand file.
- Do not put large raw footage in the repo. Tell the user to keep big files in Google Drive.
