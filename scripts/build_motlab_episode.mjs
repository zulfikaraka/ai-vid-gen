#!/usr/bin/env node
/**
 * Compiles episodes/<id>/episode.json into a ready-to-play & ready-to-render motlab project
 * inside episodes/<id>/build_motlab/ (0 Flow credits!).
 *
 * Supports two 8-bit pixel-art presets:
 *   - "engineering_hud"  (inspired by @engineeredwithin1: 2.5D pixel mechanics + telemetry HUD + hazard banners)
 *   - "biology_cutaway"  (inspired by @8bit_sciences: 2D pixel cross-section + time-lapse badge + minimal callouts)
 *
 * Outputs inside episodes/<id>/build_motlab/:
 *   - project.json                  (16:9 1920x1080 Long-Form)
 *   - project-short-<modId>.json    (9:16 1080x1920 Short/Reel per module)
 *   - scenes/long-NN.html & scenes/short-<modId>-NN.html
 *   - scenes/pixel_lib.js
 *   - audio/ (copies of VO + SFX)
 *
 * Usage:
 *   node scripts/build_motlab_episode.mjs episodes/<id>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

const epArg = process.argv[2];
if (!epArg) {
  console.error("Usage: node scripts/build_motlab_episode.mjs episodes/<id>");
  process.exit(1);
}

const epDir = path.isAbsolute(epArg) ? epArg : path.resolve(PROJECT_ROOT, epArg);
const epJsonPath = path.join(epDir, "episode.json");
if (!fs.existsSync(epJsonPath)) {
  console.error(`episode.json tidak ditemukan di ${epDir}`);
  process.exit(1);
}

const episode = JSON.parse(fs.readFileSync(epJsonPath, "utf8"));
const preset = episode.pixelPreset === "biology_cutaway" ? "biology_cutaway" : "engineering_hud";
const buildDir = path.join(epDir, "build_motlab");
const scenesDir = path.join(buildDir, "scenes");
const audioOutDir = path.join(buildDir, "audio");

fs.mkdirSync(scenesDir, { recursive: true });
fs.mkdirSync(audioOutDir, { recursive: true });

// Copy available audio files into build_motlab/audio so motlab viewer & renderer can serve them cleanly
const epAudioDir = path.join(epDir, "audio");
if (fs.existsSync(epAudioDir)) {
  for (const f of fs.readdirSync(epAudioDir)) {
    if (/\.(mp3|wav|m4a)$/i.test(f)) {
      fs.copyFileSync(path.join(epAudioDir, f), path.join(audioOutDir, f));
    }
  }
}

// Shared pixel-art & HUD library supporting both 16:9 (1920x1080) and 9:16 (1080x1920)
const pixelLibJs = `// Auto-generated motlab 8-bit renderer for Sains 60 Detik
const params = new URLSearchParams(location.search);
const SCALE = Math.max(0.25, Math.min(4, Number(params.get("scale")) || 1));

const C = {
  bg: "#091224",
  grid: "#12213d",
  cream: "#f4efe2",
  ink: "#101726",
  red: "#e63946",
  amber: "#f59e0b",
  gold: "#fbbf24",
  goldLight: "#fde68a",
  cyan: "#38bdf8",
  cyanLight: "#bae6fd",
  steel: "#64748b",
  steelLight: "#cbd5e1",
  steelDark: "#334155",
  green: "#22c55e",
  bioBg: "#120c1c",
  bioEpidermis: "#d99b78",
  bioDermis: "#b85d68",
  bioMuscle: "#9e2a3b",
  bioCell: "#e0f2fe",
  white: "#ffffff",
};

const FONT_MONO = '"Consolas", "Courier New", monospace';
const FONT_UI = '"Segoe UI", "Inter", system-ui, sans-serif';
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const prog = (t, a, b) => clamp((t - a) / Math.max(0.0001, b - a));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function wrapLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || "").trim().split(/\\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

window.bootPixelScene = function bootPixelScene(cfg) {
  const W = cfg.width;
  const H = cfg.height;
  const isPortrait = H > W;
  const PSCALE = 4;
  const PW = Math.round(W / PSCALE);
  const PH = Math.round(H / PSCALE);

  const canvas = document.getElementById("c");
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  canvas.style.width = W * SCALE + "px";
  canvas.style.height = H * SCALE + "px";
  const ctx = canvas.getContext("2d");

  const pCanvas = document.createElement("canvas");
  pCanvas.width = PW;
  pCanvas.height = PH;
  const pctx = pCanvas.getContext("2d");
  pctx.imageSmoothingEnabled = false;

  const px = (x, y, w, h, col) => {
    pctx.fillStyle = col;
    pctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const pxCircle = (cx, cy, r, col) => {
    pctx.fillStyle = col;
    const x0 = Math.round(cx), y0 = Math.round(cy), rr = Math.round(r);
    for (let dy = -rr; dy <= rr; dy++) {
      for (let dx = -rr; dx <= rr; dx++) {
        if (dx * dx + dy * dy <= rr * rr) pctx.fillRect(x0 + dx, y0 + dy, 1, 1);
      }
    }
  };
  const pxGear = (cx, cy, r, teeth, ang, col, holeCol) => {
    pxCircle(cx, cy, r, col);
    for (let i = 0; i < teeth; i++) {
      const a = ang + (i / teeth) * Math.PI * 2;
      px(cx + Math.cos(a) * (r + 3) - 3, cy + Math.sin(a) * (r + 3) - 3, 6, 6, col);
    }
    pxCircle(cx, cy, Math.max(4, Math.round(r * 0.35)), holeCol);
  };

  window.TOTAL = Math.max(1.5, Number(cfg.duration || 5));
  window.EVENTS = [{ name: "beat_start", t: 0.1 }];
  window.ready = document.fonts ? document.fonts.ready : Promise.resolve();

  window.renderAt = (t) => {
    ctx.save();
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const isBio = cfg.preset === "biology_cutaway";
    const p = clamp(t / window.TOTAL);

    // 1) Low-res Pixel Art Stage
    px(0, 0, PW, PH, isBio ? C.bioBg : C.bg);
    if (!isBio) {
      pctx.fillStyle = C.grid;
      for (let x = 0; x < PW; x += 12) pctx.fillRect(x, 0, 1, PH);
      for (let y = 0; y < PH; y += 12) pctx.fillRect(0, y, PW, 1);
    }

    const midX = Math.round(PW / 2);
    const midY = Math.round(PH * (isPortrait ? 0.52 : 0.56));

    if (isBio) {
      // 2D Pixel-Art Anatomical / Science Cutaway Layers (@8bit_sciences)
      const layerTop = midY - 76;
      px(20, layerTop, PW - 40, 26, C.bioEpidermis);
      px(20, layerTop + 26, PW - 40, 62, C.bioDermis);
      px(20, layerTop + 88, PW - 40, 68, C.bioMuscle);
      // Animated striated fibers
      for (let fy = layerTop + 94; fy < layerTop + 150; fy += 8) {
        px(24, fy, PW - 48, 2, "#7f1d1d");
      }
      // Blood vessel channel with moving red cells & glowing immune cells
      const vy = layerTop + 56;
      px(20, vy, PW - 40, 20, "#450a0a");
      for (let i = 0; i < 14; i++) {
        const bx = 24 + (((t * 36 + i * 24) % (PW - 48)));
        pxCircle(bx, vy + 10 + Math.sin(t * 5 + i) * 3, 4, i % 4 === 0 ? C.bioCell : C.red);
      }
      // Floating glowing repair/signal particles
      for (let i = 0; i < 18; i++) {
        const sx = 30 + hash(i + cfg.index * 17) * (PW - 60);
        const sy = layerTop + 16 + ((hash(i + 99) * 120 + t * 18) % 130);
        pxCircle(sx, sy, 2, i % 3 === 0 ? C.goldLight : C.cyanLight);
      }
    } else {
      // 2.5D Pixel-Art Mechanical Cutaway (@engineeredwithin1)
      const frameW = isPortrait ? 200 : 280;
      const frameH = isPortrait ? 156 : 132;
      px(midX - frameW / 2, midY - frameH / 2, frameW, frameH, "#0f1e3a");
      pctx.fillStyle = C.steelLight;
      pctx.fillRect(midX - frameW / 2, midY - frameH / 2, frameW, 2);
      pctx.fillRect(midX - frameW / 2, midY + frameH / 2 - 2, frameW, 2);
      pctx.fillRect(midX - frameW / 2, midY - frameH / 2, 2, frameH);
      pctx.fillRect(midX + frameW / 2 - 2, midY - frameH / 2, 2, frameH);

      // Interlocking synchronized planetary gears + piston/flow energy
      const spin = t * (1.2 + cfg.index * 0.15);
      pxGear(midX - 38, midY - 6, 26, 10, spin, C.gold, C.ink);
      pxGear(midX + 18, midY - 6, 18, 8, -spin * 1.35 + 0.3, C.cyan, C.ink);
      pxGear(midX + 54, midY + 24, 15, 7, spin * 1.6, C.red, C.ink);

      // Reciprocating push-rod / energy stream
      const slide = Math.round(Math.sin(t * 4.5) * 18);
      px(midX - 66 + slide, midY + 38, 62, 12, C.steelLight);
      px(midX - 66 + slide, midY + 38, 12, 12, C.amber);

      // Animated energy/airflow particles
      for (let i = 0; i < 16; i++) {
        const ax = midX - frameW / 2 + 8 + ((t * 58 + i * 21) % (frameW - 16));
        const ay = midY - frameH / 2 + 16 + Math.round(Math.sin(t * 6 + i) * 14);
        px(ax, ay, 4, 4, i % 2 === 0 ? C.cyanLight : C.goldLight);
      }
    }

    // Blit pixel-art buffer nearest-neighbor
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pCanvas, 0, 0, W, H);
    ctx.restore();

    // 2) High-Res HUD & Typography Overlay
    if (isBio) {
      // @8bit_sciences minimalist time-lapse badge top-left
      const stageLabels = ["▶ 9 SEC", "▶▶ 1 MIN", "▶▶ 1 HR", "▶▶ DAY 1", "▶▶ DAY 3"];
      const badgeText = stageLabels[cfg.index % stageLabels.length];
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(42, 46, 270, 62);
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 46, 270, 62);
      ctx.fillStyle = C.white;
      ctx.font = \`900 32px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, 42 + 135, 78);

      // Watermark top-right
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = \`700 22px \${FONT_MONO}\`;
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W - 44, 78);
    } else {
      // @engineeredwithin1 Persistent Top Telemetry HUD
      const hudH = isPortrait ? 136 : 108;
      ctx.fillStyle = "rgba(9,18,36,0.92)";
      ctx.fillRect(36, 36, W - 72, hudH);
      ctx.strokeStyle = C.steelDark;
      ctx.lineWidth = 4;
      ctx.strokeRect(36, 36, W - 72, hudH);

      // Yellow slow-mo badge
      ctx.fillStyle = C.gold;
      ctx.fillRect(56, 54, 240, 48);
      ctx.fillStyle = C.ink;
      ctx.font = \`900 28px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(["4x SLOWER", "8x SLOWER", "16x SLOWER", "32x SLOWER"][cfg.index % 4], 56 + 120, 79);

      // 10-segment bar
      const lit = Math.max(2, Math.min(10, Math.round(3 + p * 7)));
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i < lit ? (i >= 8 ? C.red : i >= 5 ? C.amber : C.cyan) : "#1e293b";
        ctx.fillRect(56 + i * 24, 112, 19, 18);
      }

      // Center watermark
      ctx.fillStyle = "#94a3b8";
      ctx.font = \`700 22px \${FONT_MONO}\`;
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W / 2, 36 + hudH / 2);

      // Right digital counter
      const rpm = Math.round(120 + (cfg.index * 90) + p * 240);
      ctx.textAlign = "right";
      ctx.fillStyle = "#94a3b8";
      ctx.font = \`700 20px \${FONT_MONO}\`;
      ctx.fillText("STEP " + String(cfg.index + 1).padStart(2, "0") + "/" + String(cfg.totalBeats).padStart(2, "0"), W - 58, 66);
      ctx.fillStyle = C.goldLight;
      ctx.font = \`900 40px \${FONT_MONO}\`;
      ctx.fillText(String(rpm).padStart(4, "0") + " RPM", W - 56, 108);

      // Numbered Industrial Step Banner
      const by = 36 + hudH + 20;
      const bh = isPortrait ? 132 : 106;
      const ap = easeOut(prog(t, 0.05, 0.4));
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.fillStyle = C.cream;
      ctx.fillRect(52, by, W - 104, bh);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 5;
      ctx.strokeRect(52, by, W - 104, bh);

      // Red step circle
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.arc(112, by + bh / 2, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.white;
      ctx.font = \`900 34px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(cfg.index + 1), 112, by + bh / 2 + 2);

      ctx.textAlign = "left";
      ctx.fillStyle = C.ink;
      ctx.font = \`900 \${isPortrait ? 34 : 36}px \${FONT_UI}\`;
      ctx.fillText((cfg.headline || cfg.episodeTitle || "SAINS 60 DETIK").slice(0, 44), 164, by + bh * 0.36);
      ctx.fillStyle = "#b91c1c";
      ctx.font = \`800 24px \${FONT_MONO}\`;
      ctx.fillText((cfg.subline || "BEDAH MEKANISME · 8-BIT SIMULATION").slice(0, 56), 164, by + bh * 0.72);
      ctx.restore();
    }

    // 3) Bottom Narration Caption Box (crisp high-contrast pixel-style plaque)
    if (cfg.narration) {
      const boxW = W - 96;
      const boxH = isPortrait ? 210 : 140;
      const boxY = H - boxH - (isPortrait ? 110 : 44);
      ctx.fillStyle = "rgba(9, 18, 36, 0.90)";
      ctx.fillRect(48, boxY, boxW, boxH);
      ctx.strokeStyle = isBio ? C.white : C.gold;
      ctx.lineWidth = 4;
      ctx.strokeRect(48, boxY, boxW, boxH);

      ctx.fillStyle = C.white;
      ctx.font = \`800 \${isPortrait ? 36 : 34}px \${FONT_UI}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapLines(ctx, cfg.narration, boxW - 56, 3);
      const lineH = isPortrait ? 48 : 42;
      const startY = boxY + boxH / 2 - ((lines.length - 1) * lineH) / 2;
      lines.forEach((ln, li) => {
        ctx.fillText(ln, W / 2, startY + li * lineH);
      });
    }

    ctx.restore();
  };

  const tParam = params.get("t");
  window.ready.then(() => window.renderAt(tParam !== null ? Number(tParam) || 0 : 0));
};
`;

fs.writeFileSync(path.join(scenesDir, "pixel_lib.js"), pixelLibJs, "utf8");

function writeSceneHtml(fileName, cfg) {
  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${fileName}</title></head>
<body style="margin:0;background:#091224;overflow:hidden"><canvas id="c"></canvas>
<script src="pixel_lib.js"></script>
<script>
window.bootPixelScene(${JSON.stringify(cfg)});
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(scenesDir, fileName), html, "utf8");
}

function buildTrackAudio(voFile, sfxFile, bgmFile) {
  const list = [];
  if (bgmFile && fs.existsSync(path.join(audioOutDir, path.basename(bgmFile)))) {
    list.push({ file: `audio/${path.basename(bgmFile)}`, start: 0, volume: 0.16 });
  }
  if (sfxFile && fs.existsSync(path.join(audioOutDir, path.basename(sfxFile)))) {
    list.push({ file: `audio/${path.basename(sfxFile)}`, start: 0, volume: 0.55 });
  }
  if (voFile && fs.existsSync(path.join(audioOutDir, path.basename(voFile)))) {
    list.push({ file: `audio/${path.basename(voFile)}`, start: 0, volume: 1.0 });
  }
  return list;
}

const allBeats = [
  ...(episode.intro?.beats || []),
  ...(episode.modules || []).flatMap((m) =>
    (m.beats || []).map((b) => ({ ...b, _modTitle: m.title || m.id }))
  ),
  ...(episode.outro?.beats || []),
];

if (allBeats.length === 0) {
  console.error("Tidak ada beats di episode.json.");
  process.exit(1);
}

// 1. Long-Form 16:9 (1920x1080) -> build_motlab/project.json
const longScenes = [];
allBeats.forEach((b, idx) => {
  const fileName = `long-${String(idx + 1).padStart(2, "0")}.html`;
  writeSceneHtml(fileName, {
    width: 1920,
    height: 1080,
    duration: Math.max(1.5, Number(b.duration || 4)),
    index: idx,
    totalBeats: allBeats.length,
    preset,
    episodeTitle: episode.title || episode.id,
    headline: b.chapter?.line1 || b._modTitle || episode.title || episode.id,
    subline: b.chapter?.line2 || (b.badges?.[0]?.text) || "SAINS 60 DETIK · 8-BIT",
    narration: b.narration || "",
    watermark: episode.watermark ? `@${episode.watermark.replace(/\s+/g, "")}` : "@SAINS60DETIK",
  });
  longScenes.push(`scenes/${fileName}`);
});

const longProject = {
  fps: 30,
  scenes: longScenes,
  audio: buildTrackAudio(episode.audio?.vo || "audio/vo_master.mp3", episode.audio?.sfx || "audio/sfx_master.wav", episode.audio?.bgm),
};
fs.writeFileSync(path.join(buildDir, "project.json"), JSON.stringify(longProject, null, 2) + "\n", "utf8");
console.log(`✅ Built motlab 16:9 Long-Form: build_motlab/project.json (${longScenes.length} scenes, preset=${preset})`);

// 2. Per-module 9:16 Shorts (1080x1920) -> build_motlab/project-short-<modId>.json
for (const mod of episode.modules || []) {
  if (!mod.beats?.length) continue;
  const shortScenes = [];
  mod.beats.forEach((b, idx) => {
    const fileName = `short-${mod.id}-${String(idx + 1).padStart(2, "0")}.html`;
    writeSceneHtml(fileName, {
      width: 1080,
      height: 1920,
      duration: Math.max(1.5, Number(b.duration || 4)),
      index: idx,
      totalBeats: mod.beats.length,
      preset,
      episodeTitle: mod.title || episode.title,
      headline: b.chapter?.line1 || mod.title || episode.title,
      subline: b.chapter?.line2 || (b.badges?.[0]?.text) || "SAINS 60 DETIK · SHORTS",
      narration: b.narration || "",
      watermark: episode.watermark ? `@${episode.watermark.replace(/\s+/g, "")}` : "@SAINS60DETIK",
    });
    shortScenes.push(`scenes/${fileName}`);
  });
  const shortProj = {
    fps: 30,
    scenes: shortScenes,
    audio: buildTrackAudio(mod.audio_vo || `audio/vo_${mod.id}.mp3`, `audio/sfx_${mod.id}.wav`, episode.audio?.bgm),
  };
  const outName = `project-short-${mod.id}.json`;
  fs.writeFileSync(path.join(buildDir, outName), JSON.stringify(shortProj, null, 2) + "\n", "utf8");
  console.log(`✅ Built motlab 9:16 Short: build_motlab/${outName} (${shortScenes.length} scenes)`);
}
