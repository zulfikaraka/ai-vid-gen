#!/usr/bin/env node
/**
 * Generates four 7-second MP4 animation demos (16:9, 30fps, with synced SFX)
 * showcasing the 4 new code-driven styles:
 *   1. glow_sketch
 *   2. chalkboard
 *   3. flat_vector
 *   4. minimal_line
 *
 * Outputs into: ai-vid-gen/style_demos/demo_<style>_7s.mp4
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AI_VID_GEN_ROOT = path.resolve(__dirname, "..");
const WORKSPACE_ROOT = path.resolve(AI_VID_GEN_ROOT, "..");
const MOTLAB_CLI = path.join(WORKSPACE_ROOT, "motlab", "bin", "motlab.js");
const OUT_ROOT = path.join(AI_VID_GEN_ROOT, "style_demos");
fs.mkdirSync(OUT_ROOT, { recursive: true });

const STYLES = [
  {
    id: "glow_sketch",
    headline: "TIANG L & PENDULUM VAKUM",
    narration: "Tanpa molekul udara di Bulan, bendera berayun bebas layaknya pendulum fisika.",
  },
  {
    id: "chalkboard",
    headline: "HUKUM INERSIA DI BULAN",
    narration: "Tiang berbentuk L menopang kain agar tetap terbentang tanpa angin di ruang hampa.",
  },
  {
    id: "flat_vector",
    headline: "BUKTI FISIKA APOLLO 11",
    narration: "Ayunan kain yang lama berhenti justru membuktikan pendaratan terjadi di ruang vakum.",
  },
  {
    id: "minimal_line",
    headline: "SIMULASI 0.00 ATMOSFER",
    narration: "Di ruang tanpa gesekan udara, energi gerak bertahan jauh lebih lama daripada di Bumi.",
  },
];

for (const st of STYLES) {
  const epDir = path.join(OUT_ROOT, `_tmp_${st.id}`);
  fs.mkdirSync(epDir, { recursive: true });
  const epJson = {
    id: `demo_${st.id}`,
    title: `Demo 7s — ${st.id}`,
    watermark: "SAINS 60 DETIK",
    engine: "motlab_8bit",
    pixelPreset: st.id,
    audio: { sfx: "audio/sfx_master.wav" },
    intro: {
      beats: [
        {
          duration: 7.0,
          theme: "cutaway",
          motion: "push-in",
          narration: st.narration,
          chapter: { line1: st.headline, line2: `STYLE: ${st.id.toUpperCase()}`, accent: "yellow" },
          badges: [{ text: "0.00 ATM VAKUM", variant: "fact", pos: { x: 78, y: 20 } }],
        },
      ],
    },
    modules: [],
    outro: { beats: [] },
  };
  fs.writeFileSync(path.join(epDir, "episode.json"), JSON.stringify(epJson, null, 2) + "\n", "utf8");

  console.log(`\n=== [${st.id}] Generating SFX + motlab scenes (7.0s) ===`);
  let r = spawnSync("node", ["scripts/sfx_generate.mjs", epDir], { cwd: AI_VID_GEN_ROOT, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status || 1);

  r = spawnSync("node", ["scripts/build_motlab_episode.mjs", epDir, "--preset", st.id], {
    cwd: AI_VID_GEN_ROOT,
    stdio: "inherit",
  });
  if (r.status !== 0) process.exit(r.status || 1);

  const projPath = path.join(epDir, "build_motlab", "project.json");
  console.log(`=== [${st.id}] Rendering MP4 via motlab ===`);
  r = spawnSync("node", [MOTLAB_CLI, "render", projPath, "--scale", "0.75"], {
    cwd: AI_VID_GEN_ROOT,
    stdio: "inherit",
  });
  if (r.status !== 0) process.exit(r.status || 1);

  const motlabOut = path.join(epDir, "build_motlab", "out");
  const mp4s = fs
    .readdirSync(motlabOut)
    .filter((f) => f.toLowerCase().endsWith(".mp4"))
    .map((f) => ({ f, mtime: fs.statSync(path.join(motlabOut, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (!mp4s.length) {
    console.error(`No MP4 produced for ${st.id}`);
    process.exit(1);
  }
  const finalMp4 = path.join(OUT_ROOT, `demo_${st.id}_7s.mp4`);
  fs.copyFileSync(path.join(motlabOut, mp4s[0].f), finalMp4);
  const kb = (fs.statSync(finalMp4).size / 1024).toFixed(0);
  console.log(`✅ Saved ${finalMp4} (${kb} KB)`);
}
console.log("\n🎉 All 4 style demo MP4s generated!");
