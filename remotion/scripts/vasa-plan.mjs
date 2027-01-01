// Writes src/videos/vasa/SHOTPLAN.md from story.ts (run again after the voice timings are in). usage: node scripts/vasa-plan.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url), { buildSync } = require("esbuild");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vasa-")), "s.cjs");
buildSync({ entryPoints: ["src/videos/vasa/story.ts"], bundle: true, platform: "node", format: "cjs", outfile: tmp });
const S = require(tmp), sec = (f) => (f / S.FPS).toFixed(1);
let o = `# De Vasa: shotplan\n\nGemaakt uit \`story.ts\` met \`node scripts/vasa-plan.mjs\`. ${S.SHOTS.length} shots, ${sec(S.TOTAL)} s, 30 fps. Tijden zijn ${S.WORDS ? "uit de stemopname" : "**geschat** tot de stem is opgenomen"}.\n`;
o += `\nScherptediepte: 0 = alles scherp, hoger = wazigere achtergrond. Overgang: zonder vermelding een harde overgang.\n`;
S.SHOTS.forEach((s, i) => {
  const a = S.STARTS[i], b = S.endOf(i);
  if (b - a < 20) console.warn(`shot ${s.id} is only ${b - a} frames`);
  o += `\n## ${s.id}. "${s.from} ..."\n${sec(a)}-${sec(b)} s (frames ${a}-${b - 1}) · ${s.size} · ${s.light} · scherptediepte ${s.dof}${s.xfade ? ` · overvloei ${s.xfade} f` : ""}${i === 1 ? " · begint met witte flits" : ""}\n- **Beeld:** ${s.picture}\n- **Geluid:** ${s.sound}\n`;
});
fs.writeFileSync("src/videos/vasa/SHOTPLAN.md", o);
console.log(S.SHOTS.map((s, i) => `${s.id}:${S.STARTS[i]}+${S.endOf(i) - S.STARTS[i]}`).join(" "), "total", S.TOTAL);
