// See all configuration options: https://remotion.dev/docs/config
// Each option also is available as a CLI flag: https://remotion.dev/docs/cli

// Note: When using the Node.JS APIs, the config file doesn't apply. Instead, pass options directly to the APIs

import { Config } from "@remotion/cli/config";
import { existsSync, readdirSync } from "node:fs";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);

// Claude Code cloud sessions block Remotion's own Chrome download.
// Use the Chromium that ships in the container when it is there.
const pw = "/opt/pw-browsers";
if (existsSync(pw)) {
  const dirs = readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).sort();
  const chrome = dirs.map((d) => `${pw}/${d}/chrome-linux64/chrome`).reverse().find((p) => existsSync(p));
  if (chrome) Config.setBrowserExecutable(chrome);
}
