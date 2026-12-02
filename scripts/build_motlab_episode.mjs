#!/usr/bin/env node
/**
 * Compiles episodes/<id>/episode.json into a fluid, dynamic motlab 8-bit project
 * inside episodes/<id>/build_motlab/ (0 Flow credits!).
 *
 * Upgraded for HyperFrames-level dynamism in 8-bit style:
 *   - Smooth eased camera choreography per beat (push-in, pull-out, zoom-in, pan, drift)
 *   - Word-by-word karaoke captions synced to audio/words.json
 *   - Animated viral_hook, stat_bars, badges, callouts, and microscope scanner reticle
 *   - Live animated HUD telemetry waveform / biology pulse + ambient specular sweep & particles
 *   - Crisp pixel-bar wipe-in & spring-eased banner entrances
 *
 * Supports two 8-bit presets:
 *   - "engineering_hud"  (@engineeredwithin1: 2.5D pixel mechanics + telemetry HUD)
 *   - "biology_cutaway"  (@8bit_sciences: 2D pixel cross-section + time-lapse badge)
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
const VALID_PRESETS = ["engineering_hud", "biology_cutaway", "glow_sketch", "chalkboard", "flat_vector", "minimal_line"];
const presetFlagIdx = process.argv.indexOf("--preset");
const presetArg = presetFlagIdx > -1 ? process.argv[presetFlagIdx + 1] : "";
const preset = VALID_PRESETS.includes(presetArg)
  ? presetArg
  : VALID_PRESETS.includes(episode.pixelPreset)
  ? episode.pixelPreset
  : "engineering_hud";
const buildDir = path.join(epDir, "build_motlab");
const scenesDir = path.join(buildDir, "scenes");
const audioOutDir = path.join(buildDir, "audio");
const imagesOutDir = path.join(buildDir, "images");

fs.mkdirSync(scenesDir, { recursive: true });
fs.mkdirSync(audioOutDir, { recursive: true });
fs.mkdirSync(imagesOutDir, { recursive: true });

// Copy available 8-bit stills into build_motlab/images
const ep8BitDir = path.join(epDir, "assets", "stills_8bit");
if (fs.existsSync(ep8BitDir)) {
  for (const f of fs.readdirSync(ep8BitDir)) {
    if (/\.(png|jpg|jpeg|webp)$/i.test(f)) {
      fs.copyFileSync(path.join(ep8BitDir, f), path.join(imagesOutDir, f));
    }
  }
}

// Copy available audio files into build_motlab/audio
const epAudioDir = path.join(epDir, "audio");
if (fs.existsSync(epAudioDir)) {
  for (const f of fs.readdirSync(epAudioDir)) {
    if (/\.(mp3|wav|m4a)$/i.test(f)) {
      fs.copyFileSync(path.join(epAudioDir, f), path.join(audioOutDir, f));
    }
  }
}

// Load word-level timestamps from audio/words.json for fluid karaoke captions
let masterWords = [];
const wordsPath = path.join(epAudioDir, "words.json");
if (fs.existsSync(wordsPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(wordsPath, "utf8"));
    if (Array.isArray(raw)) {
      masterWords = raw
        .map((w) => ({
          word: String(w.word || w.w || "").trim(),
          start: Number(w.start ?? w.s ?? 0),
          end: Number(w.end ?? w.e ?? 0),
        }))
        .filter((w) => w.word);
    }
  } catch {
    masterWords = [];
  }
}

function sliceWordsForWindow(words, startSec, endSec) {
  return words
    .filter((w) => w.start >= startSec - 0.08 && w.start < endSec - 0.02)
    .map((w) => ({
      w: w.word,
      s: Number(Math.max(0, w.start - startSec).toFixed(3)),
      e: Number(Math.max(0.05, Math.min(endSec - startSec, w.end - startSec)).toFixed(3)),
    }));
}

function detectSceneRig(beat, preset) {
  const txt = `${beat.chapter?.line1 || ""} ${beat.chapter?.line2 || ""} ${beat.narration || ""} ${beat.visual?.prompt || ""}`.toLowerCase();
  if (/(molekul|gesekan atmosfer|berudara|dibanding|split.*comparison|drag)/.test(txt)) return "vacuum_vs_air";
  if (/(bendera|tiang|pendulum|flag|berkibar|inersia)/.test(txt)) return "lunar_flag_pendulum";
  if (/(bintang|exposure|eksposur|kamera|hasselblad|lensa|shutter|aperture|gelap|silau)/.test(txt)) return "camera_exposure";
  if (/(bayangan|shadow|kontur|kawah|berbukit|sejajar|perspektif|wide-angle|lereng)/.test(txt)) return "shadow_terrain";
  if (/(apollo|bulan|1969|astronot|rekayasa studio)/.test(txt)) return "apollo_overview";
  return preset === "biology_cutaway" ? "biology_cutaway" : "engineering_cutaway";
}

// Shared fluid 8-bit Canvas renderer supporting both 16:9 (1920x1080) and 9:16 (1080x1920)
const pixelLibJs = `// Fluid & Dynamic motlab 8-bit renderer for Sains 60 Detik
const params = new URLSearchParams(location.search);
const SCALE = Math.max(0.25, Math.min(4, Number(params.get("scale")) || 1));

const C = {
  bg: "#091224",
  grid: "#12213d",
  cream: "#f4efe2",
  ink: "#101726",
  red: "#ef4444",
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
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOutSine = (x) => -(Math.cos(Math.PI * clamp(x)) - 1) / 2;
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp(x);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function groupWordsIntoPhrases(words, maxWords = 5) {
  const phrases = [];
  let buf = [];
  for (let i = 0; i < words.length; i++) {
    const cur = words[i];
    const prev = buf[buf.length - 1];
    const gap = prev ? cur.s - prev.e : 0;
    const prevEndsSentence = prev && /[.!?]$/.test(prev.w);
    if (buf.length && (buf.length >= maxWords || gap > 0.42 || prevEndsSentence)) {
      phrases.push({ start: buf[0].s, end: buf[buf.length - 1].e, words: buf });
      buf = [];
    }
    buf.push(cur);
  }
  if (buf.length) phrases.push({ start: buf[0].s, end: buf[buf.length - 1].e, words: buf });
  return phrases;
}

function synthesizeWordTimings(narration, duration) {
  const tokens = String(narration || "").trim().split(/\\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const span = Math.max(0.5, duration - 0.35);
  const step = span / tokens.length;
  return tokens.map((w, i) => ({
    w,
    s: Number((0.12 + i * step).toFixed(3)),
    e: Number((0.12 + (i + 1) * step).toFixed(3)),
  }));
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

  const wordList = (cfg.words && cfg.words.length) ? cfg.words : synthesizeWordTimings(cfg.narration, window.TOTAL);
  const phrases = groupWordsIntoPhrases(wordList, isPortrait ? 4 : 6);

  let bgImg = null;
  const imgReady = cfg.bgImage
    ? new Promise((resolve) => {
        const im = new Image();
        im.onload = () => { bgImg = im; resolve(); };
        im.onerror = () => resolve();
        im.src = cfg.bgImage;
      })
    : Promise.resolve();

  window.ready = Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    imgReady,
  ]);

  function computeCamera(motion, p, t, idx) {
    const ease = easeInOutSine(p);
    // Subtle punch-in settle at beat start for snappy kinetic feel
    const introKick = (1 - easeOutCubic(prog(t, 0, 0.42))) * 0.035;
    const m = motion || ["push-in", "pan-right", "pull-out", "pan-left", "zoom-in"][idx % 5];
    let zoom = 1.06 + ease * 0.10 + introKick;
    let panX = 0;
    let panY = 0;
    if (m === "zoom-in") {
      zoom = 1.04 + ease * 0.15 + introKick;
      panY = -ease * 16;
    } else if (m === "pull-out") {
      zoom = 1.18 - ease * 0.11 + introKick;
    } else if (m === "pan-left") {
      zoom = 1.12 + ease * 0.04 + introKick;
      panX = (0.5 - ease) * 68;
    } else if (m === "pan-right") {
      zoom = 1.12 + ease * 0.04 + introKick;
      panX = (ease - 0.5) * 68;
    } else {
      // push-in + gentle orbital drift
      zoom = 1.05 + ease * 0.11 + introKick;
      panX = Math.sin(t * 0.7 + idx) * 14;
      panY = Math.cos(t * 0.5 + idx) * 10;
    }
    return { zoom, panX, panY };
  }

  function drawProceduralOverlay(proc, t, isBio) {
    if (!proc) return;
    if (proc.type === "viral_hook") {
      const boxW = isPortrait ? W - 96 : Math.min(1360, W - 200);
      const cx = W / 2;
      const baseY = isPortrait ? H * 0.34 : H * 0.31;
      const ap = easeOutBack(prog(t, 0.08, 0.5));

      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(0.92 + 0.08 * ap, 0.92 + 0.08 * ap);
      ctx.globalAlpha = clamp(prog(t, 0.04, 0.32));

      // Dark translucent glass card behind hook so it pops cleanly over 8-bit art
      const cardH = isPortrait ? 520 : 410;
      ctx.fillStyle = "rgba(9, 14, 28, 0.84)";
      roundRect(ctx, -boxW / 2, -46, boxW, cardH, 18);
      ctx.fill();
      ctx.strokeStyle = proc.accent === "red" ? C.red : C.cyan;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Pulsing kicker pill
      const pulse = 0.6 + 0.4 * Math.sin(t * 9);
      ctx.fillStyle = proc.accent === "red" ? "rgba(239,68,68,0.22)" : "rgba(56,189,248,0.22)";
      roundRect(ctx, -210, -22, 420, 44, 22);
      ctx.fill();
      ctx.fillStyle = proc.accent === "red" ? C.red : C.cyan;
      ctx.beginPath();
      ctx.arc(-176, 0, 8 * (0.85 + 0.25 * pulse), 0, Math.PI * 2);
      ctx.fill();
      ctx.font = \`800 22px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = C.white;
      ctx.fillText(proc.kicker || "FAKTA TERSEMBUNYI", 10, 1);

      // Main headline
      ctx.font = \`900 \${isPortrait ? 64 : 74}px \${FONT_UI}\`;
      ctx.fillStyle = C.white;
      ctx.fillText((proc.headline || "").slice(0, 36), 0, 86);

      // Highlight ribbon sweep
      if (proc.highlight) {
        const hp = easeOutCubic(prog(t, 0.28, 0.72));
        const hw = Math.min(boxW - 90, 760) * hp;
        ctx.fillStyle = proc.accent === "red" ? C.red : C.cyan;
        ctx.fillRect(-hw / 2, 134, hw, 72);
        ctx.fillStyle = C.white;
        ctx.font = \`900 \${isPortrait ? 44 : 50}px \${FONT_UI}\`;
        ctx.globalAlpha = prog(t, 0.42, 0.72);
        ctx.fillText(proc.highlight.slice(0, 36), 0, 172);
        ctx.globalAlpha = 1;
      }

      // Staggered myth chips
      const chips = proc.strikeItems || [];
      if (chips.length) {
        const chipW = isPortrait ? 380 : 410;
        const gap = 24;
        const totalW = chips.length * chipW + (chips.length - 1) * gap;
        chips.forEach((txt, ci) => {
          const cp = easeOutBack(prog(t, 0.55 + ci * 0.22, 0.92 + ci * 0.22));
          if (cp <= 0.01) return;
          const x = -totalW / 2 + ci * (chipW + gap) + chipW / 2;
          const y = 250;
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(cp, cp);
          ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
          roundRect(ctx, -chipW / 2, -24, chipW, 48, 8);
          ctx.fill();
          ctx.strokeStyle = C.gold;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = C.goldLight;
          ctx.font = \`800 22px \${FONT_MONO}\`;
          ctx.fillText("✕ " + txt, 0, 1);
          ctx.restore();
        });
      }

      // Animated 0->100% metric bar
      if (proc.metric) {
        const mp = easeOutCubic(prog(t, 0.85, 1.85));
        const barW = boxW - 140;
        const by = 312;
        ctx.textAlign = "left";
        ctx.fillStyle = C.steelLight;
        ctx.font = \`800 20px \${FONT_MONO}\`;
        ctx.fillText(proc.metric.label || "METRIC", -barW / 2, by - 12);
        ctx.textAlign = "right";
        ctx.fillStyle = proc.metric.color || C.red;
        ctx.fillText(proc.metric.value || "", barW / 2, by - 12);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-barW / 2, by, barW, 24);
        const fillW = barW * (Number(proc.metric.percent || 100) / 100) * mp;
        ctx.fillStyle = proc.metric.color || C.red;
        ctx.fillRect(-barW / 2, by, fillW, 24);
        // Pixel ticks over bar
        ctx.fillStyle = "rgba(9,18,36,0.5)";
        for (let sx = -barW / 2 + 16; sx < barW / 2; sx += 18) ctx.fillRect(sx, by, 3, 24);
      }

      ctx.restore();
    } else if (proc.type === "stat_bars") {
      const items = proc.items || [];
      if (!items.length) return;
      const cardW = isPortrait ? W - 96 : Math.min(1180, W - 260);
      const rowH = 92;
      const cardH = 64 + items.length * rowH;
      const cx = W / 2;
      const cy = isPortrait ? H * 0.48 : H * 0.52;
      const ap = easeOutCubic(prog(t, 0.08, 0.45));

      ctx.save();
      ctx.translate(cx, cy + (1 - ap) * 28);
      ctx.globalAlpha = ap;
      ctx.fillStyle = "rgba(9, 16, 32, 0.88)";
      roundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 16);
      ctx.fill();
      ctx.strokeStyle = isBio ? C.white : C.cyan;
      ctx.lineWidth = 3;
      ctx.stroke();

      items.forEach((item, idx) => {
        const ip = easeOutCubic(prog(t, 0.25 + idx * 0.25, 1.15 + idx * 0.25));
        const y = -cardH / 2 + 48 + idx * rowH;
        const barW = cardW - 96;
        ctx.textAlign = "left";
        ctx.fillStyle = C.white;
        ctx.font = \`800 26px \${FONT_UI}\`;
        ctx.fillText(item.label || "", -barW / 2, y);
        ctx.textAlign = "right";
        ctx.fillStyle = item.color || C.gold;
        ctx.font = \`900 26px \${FONT_MONO}\`;
        ctx.fillText(item.valueText || "", barW / 2, y);

        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-barW / 2, y + 14, barW, 28);
        const fill = barW * (Number(item.percent || 50) / 100) * ip;
        ctx.fillStyle = item.color || C.gold;
        ctx.fillRect(-barW / 2, y + 14, fill, 28);
        ctx.fillStyle = "rgba(9,18,36,0.45)";
        for (let sx = -barW / 2 + 16; sx < barW / 2; sx += 18) ctx.fillRect(sx, y + 14, 3, 28);
      });
      ctx.restore();
    }
  }

  function drawBadgesAndCallouts(t) {
    // Animated pointer callouts
    (cfg.callouts || []).forEach((c, ci) => {
      const cp = easeOutCubic(prog(t, 0.35 + ci * 0.18, 0.85 + ci * 0.18));
      if (cp <= 0.01) return;
      const from = isPortrait && c.from9x16 ? c.from9x16 : c.from;
      const to = isPortrait && c.to9x16 ? c.to9x16 : c.to;
      if (!from || !to) return;
      const x1 = (from.x / 100) * W, y1 = (from.y / 100) * H;
      const x2 = (to.x / 100) * W, y2 = (to.y / 100) * H;
      const mx = x1 + (x2 - x1) * cp;
      const my = y1 + (y2 - y1) * cp;
      ctx.save();
      ctx.strokeStyle = c.color || C.gold;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.stroke();
      if (cp > 0.85) {
        const pulse = 1 + 0.25 * Math.sin(t * 8 + ci);
        ctx.fillStyle = c.color || C.gold;
        ctx.beginPath();
        ctx.arc(x2, y2, 10 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // Spring pop-in badges (MITOS / FAKTA)
    (cfg.badges || []).forEach((b, bi) => {
      const bp = easeOutBack(prog(t, 0.25 + bi * 0.16, 0.65 + bi * 0.16));
      if (bp <= 0.01) return;
      const pos = isPortrait && b.pos9x16 ? b.pos9x16 : b.pos || { x: 50, y: 50 };
      const bx = (pos.x / 100) * W;
      const by = (pos.y / 100) * H;
      const txt = String(b.text || "").toUpperCase();
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(bp, bp);
      ctx.font = \`900 26px \${FONT_MONO}\`;
      const tw = ctx.measureText(txt).width + 44;
      const fill = b.variant === "myth" ? C.red : b.variant === "warn" ? C.amber : C.green;
      ctx.fillStyle = fill;
      roundRect(ctx, -tw / 2, -24, tw, 48, 8);
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = b.variant === "warn" ? C.ink : C.white;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, 0, 1);
      ctx.restore();
    });
  }

  function drawKaraokeCaptions(t, isBio) {
    if (!phrases.length) return;
    let activeIdx = phrases.findIndex((ph) => t >= ph.start - 0.12 && t <= ph.end + 0.25);
    if (activeIdx === -1) {
      // Hold last spoken phrase or first upcoming phrase
      activeIdx = phrases.findIndex((ph) => t < ph.start);
      if (activeIdx === -1) activeIdx = phrases.length - 1;
      else if (activeIdx > 0) activeIdx = activeIdx - 1;
    }
    const ph = phrases[activeIdx];
    if (!ph) return;

    const enter = easeOutBack(prog(t, ph.start - 0.12, ph.start + 0.16));
    const boxY = H - (isPortrait ? 250 : 128);

    ctx.save();
    ctx.translate(W / 2, boxY + (1 - clamp(enter)) * 18);
    ctx.globalAlpha = clamp(enter);

    const fontSize = isPortrait ? 52 : 46;
    ctx.font = \`900 \${fontSize}px \${FONT_UI}\`;
    const spaceW = ctx.measureText(" ").width * 1.15;
    const widths = ph.words.map((item) => ctx.measureText(item.w).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, ph.words.length - 1);

    // Crisp pill backdrop
    const padX = 34, padY = 20;
    ctx.fillStyle = "rgba(9, 14, 28, 0.88)";
    roundRect(ctx, -totalW / 2 - padX, -fontSize / 2 - padY, totalW + padX * 2, fontSize + padY * 2, 14);
    ctx.fill();
    ctx.strokeStyle = isBio ? "rgba(255,255,255,0.65)" : C.gold;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let cursorX = -totalW / 2;
    ph.words.forEach((item, wi) => {
      const isActive = t >= item.s - 0.04 && t <= item.e + 0.08;
      const isSpoken = t > item.e + 0.08;
      const wordScale = isActive ? 1.09 : 1.0;
      const cx = cursorX + widths[wi] / 2;
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(wordScale, wordScale);
      // Heavy retro drop-shadow
      ctx.fillStyle = "rgba(0,0,0,0.85)";
      ctx.fillText(item.w, -widths[wi] / 2 + 3, 4);
      ctx.fillStyle = isActive ? (isBio ? C.cyanLight : C.gold) : isSpoken ? C.white : "#94a3b8";
      ctx.fillText(item.w, -widths[wi] / 2, 0);
      ctx.restore();
      cursorX += widths[wi] + spaceW;
    });

    ctx.restore();
  }

  function drawAnimatedSpriteRig(rig, t, p) {
    // Clear low-res pixel sprite layer (transparent so backdrop shows through cleanly!)
    pctx.clearRect(0, 0, PW, PH);
    const midX = Math.round(PW / 2);
    const midY = Math.round(PH * (isPortrait ? 0.54 : 0.57));

    if (rig === "lunar_flag_pendulum") {
      // Multi-layer lunar ground + telescoping L-rod + sinusoidal vacuum pendulum flag
      const groundY = midY + 54;
      px(midX - 115, groundY, 230, 26, "#475569");
      px(midX - 100, groundY + 4, 200, 18, "#64748b");
      pxCircle(midX - 64, groundY + 12, 8, "#334155");
      pxCircle(midX + 58, groundY + 14, 10, "#334155");

      // Pole planting drop-in (0.0 -> 0.65s)
      const plant = easeOutBack(prog(t, 0.05, 0.65));
      const poleX = midX - 42;
      const poleTop = groundY - Math.round(104 * plant);
      px(poleX, poleTop, 5, Math.round(104 * plant), C.steelLight);
      px(poleX + 1, poleTop, 2, Math.round(104 * plant), C.white);

      // Horizontal L-rod telescoping out (0.65 -> 1.45s — synced with addServoExtend + addMechClick!)
      const rodExt = easeOutCubic(prog(t, 0.65, 1.45));
      const rodLen = Math.round(86 * rodExt);
      if (rodLen > 2) {
        px(poleX + 4, poleTop + 2, rodLen, 4, C.gold);
        px(poleX + 4 + rodLen - 4, poleTop + 1, 5, 6, C.amber);
      }

      // Multi-segment rippled flag swinging in vacuum pendulum physics (synced with whoosh!)
      if (rodLen > 12) {
        const swingPhase = t > 1.45 ? (t - 1.45) * 3.0 : 0;
        const amp = 5.5 + 1.8 * Math.sin(t * 0.8);
        for (let fx = 0; fx < rodLen - 4; fx += 4) {
          const ratio = fx / Math.max(1, rodLen);
          const waveY = Math.round(Math.sin(swingPhase - ratio * 3.2) * amp * ratio);
          const swayX = Math.round(Math.sin(swingPhase) * 3 * ratio);
          for (let row = 0; row < 10; row++) {
            const isCanton = fx < 30 && row < 5;
            const col = isCanton ? "#1d4ed8" : row % 2 === 0 ? C.red : C.white;
            px(poleX + 6 + fx + swayX, poleTop + 6 + row * 4 + waveY, 4, 4, col);
          }
        }
        // Velocity inertia vector arrow (green) oscillating below flag
        const vecX = Math.round(Math.cos(swingPhase) * 28);
        px(midX + 6, poleTop + 56, Math.abs(vecX) + 8, 3, C.green);
        px(midX + 6 + (vecX > 0 ? Math.abs(vecX) + 6 : -4), poleTop + 53, 5, 9, C.green);
      }
    } else if (rig === "vacuum_vs_air") {
      // Split-screen lab comparison: Left = Earth (air molecules damp motion), Right = Moon (vacuum free pendulum)
      const boxW = isPortrait ? 106 : 138;
      const boxH = 112;
      const leftX = midX - boxW - 8;
      const rightX = midX + 8;
      const topY = midY - 48;

      // Left chamber (Earth Air)
      px(leftX, topY, boxW, boxH, "rgba(15,30,58,0.86)");
      px(leftX, topY, boxW, 3, C.cyan);
      // Right chamber (Moon Vacuum)
      px(rightX, topY, boxW, boxH, "rgba(10,16,30,0.92)");
      px(rightX, topY, boxW, 3, C.green);

      // Left: Damped pendulum + colliding blue air molecules
      const earthAmp = Math.max(0.06, Math.exp(-t * 0.65) * 0.85);
      const earthAng = Math.sin(t * 5.2) * earthAmp;
      for (let s = 0; s < 14; s++) {
        const px1 = leftX + boxW / 2 + Math.sin(earthAng) * s * 4.5;
        const py1 = topY + 18 + Math.cos(earthAng) * s * 4.5;
        px(px1 - 3, py1, 7, 5, s % 2 === 0 ? C.amber : C.white);
      }
      for (let m = 0; m < 18; m++) {
        const mx = leftX + 8 + ((hash(m * 11) * (boxW - 16) + t * (28 + (m % 4) * 12)) % (boxW - 16));
        const my = topY + 14 + ((hash(m * 29) * (boxH - 22) + Math.sin(t * 6 + m) * 8 + boxH) % (boxH - 22));
        pxCircle(mx, my, 2, C.cyanLight);
      }

      // Right: Undamped continuous vacuum pendulum + glowing green arc trajectory
      const moonAng = Math.sin(t * 3.4) * 0.72;
      for (let a = -0.72; a <= 0.72; a += 0.12) {
        const ax = rightX + boxW / 2 + Math.sin(a) * 64;
        const ay = topY + 18 + Math.cos(a) * 64;
        px(ax, ay, 2, 2, "rgba(34,197,94,0.45)");
      }
      for (let s = 0; s < 14; s++) {
        const px2 = rightX + boxW / 2 + Math.sin(moonAng) * s * 4.5;
        const py2 = topY + 18 + Math.cos(moonAng) * s * 4.5;
        px(px2 - 3, py2, 7, 5, s % 2 === 0 ? C.green : C.white);
      }
    } else if (rig === "camera_exposure") {
      // Animated 8-bit Hasselblad camera cutaway + iris aperture + sunlight rays + fading stars
      const camX = midX + 18;
      const camY = midY - 6;
      // Dim stars on left sky that fade out as exposure tightens (1.5s shutter click!)
      const expFactor = clamp(1 - prog(t, 1.2, 2.2) * 0.88);
      for (let s = 0; s < 22; s++) {
        const sx = midX - 130 + hash(s * 7) * 120;
        const sy = midY - 64 + hash(s * 13) * 80;
        if (expFactor > 0.15) px(sx, sy, 2, 2, \`rgba(255,255,255,\${expFactor.toFixed(2)})\`);
      }

      // Bright lunar ground reflecting sunlight rays into lens
      px(midX - 136, midY + 40, 140, 22, "#cbd5e1");
      for (let r = 0; r < 4; r++) {
        const rayProg = easeOutCubic(prog(t, 0.25 + r * 0.12, 1.3 + r * 0.12));
        const x1 = midX - 110 + r * 22;
        const y1 = midY + 38;
        const x2 = x1 + (camX - 38 - x1) * rayProg;
        const y2 = y1 + (camY - 6 + r * 4 - y1) * rayProg;
        for (let k = 0; k <= 16; k++) {
          px(x1 + (x2 - x1) * (k / 16), y1 + (y2 - y1) * (k / 16), 3, 2, C.goldLight);
        }
      }

      // Camera body + barrel
      px(camX - 12, camY - 34, 72, 68, C.steelDark);
      px(camX - 8, camY - 30, 64, 60, C.steel);
      px(camX - 42, camY - 22, 34, 44, C.steelLight);
      // Animated iris aperture closing at shutter click (1.5s & 4.6s)
      const pulseClose = Math.exp(-Math.pow((t - 1.5) * 6, 2)) + Math.exp(-Math.pow((t - 4.6) * 6, 2));
      const irisR = Math.max(4, Math.round(14 - pulseClose * 10));
      pxCircle(camX - 24, camY, 16, C.ink);
      pxCircle(camX - 24, camY, irisR, C.cyan);
      pxCircle(camX - 24, camY, Math.max(2, irisR - 5), C.cyanLight);

      // Shutter flash burst at 1.5s
      if (pulseClose > 0.35) {
        pxCircle(camX - 24, camY, Math.round(28 * pulseClose), "rgba(255,255,255,0.45)");
      }
    } else if (rig === "shadow_terrain") {
      // Undulating lunar craters + parallel sun rays + bent/diverging ground shadows
      const baseY = midY + 42;
      for (let x = -135; x <= 135; x += 3) {
        const slope = Math.round(Math.sin(x * 0.045) * 14 + Math.cos(x * 0.09) * 6);
        px(midX + x, baseY + slope, 3, 38 - slope, "#475569");
        px(midX + x, baseY + slope, 3, 4, "#94a3b8");
      }

      // Parallel golden sun rays sweeping from top-left (synced with addLaserSweep!)
      const rayP = easeOutCubic(prog(t, 0.35, 1.55));
      for (let r = 0; r < 5; r++) {
        const sx = midX - 130 + r * 46;
        const sy = midY - 68;
        const ex = sx + 88 * rayP;
        const ey = sy + 96 * rayP;
        for (let k = 0; k <= 18; k++) {
          px(sx + (ex - sx) * (k / 18), sy + (ey - sy) * (k / 18), 2, 2, C.gold);
        }
      }

      // Two lunar objects (astronaut sprite + rock) casting angled shadows on different slopes
      const obj1X = midX - 48, obj1Y = baseY - 10;
      px(obj1X, obj1Y - 26, 12, 26, C.white);
      px(obj1X + 2, obj1Y - 24, 8, 8, C.gold); // helmet visor
      // Shadow 1 angled upward along slope
      const shP = easeOutCubic(prog(t, 0.9, 1.8));
      for (let s = 0; s < Math.round(44 * shP); s += 3) {
        px(obj1X + 12 + s, obj1Y - Math.round(s * 0.28), 4, 4, C.ink);
      }

      const obj2X = midX + 34, obj2Y = baseY + 6;
      px(obj2X, obj2Y - 18, 16, 18, C.steelLight);
      // Shadow 2 angled downward along crater dip
      for (let s = 0; s < Math.round(48 * shP); s += 3) {
        px(obj2X + 16 + s, obj2Y + Math.round(s * 0.24), 4, 4, C.ink);
      }
    } else if (rig === "apollo_overview") {
      // Earth floating in dark lunar sky + Lunar ground + orbiting Hasselblad + radar ping
      pxCircle(midX - 74, midY - 36, 18, "#2563eb");
      px(midX - 84, midY - 44, 12, 8, C.green);
      px(midX - 70, midY - 32, 10, 6, C.green);
      px(midX - 80, midY - 48, 14, 3, C.white);

      // Lunar surface + bootprint
      px(midX - 125, midY + 34, 250, 32, "#475569");
      px(midX - 36, midY + 42, 18, 10, "#1e293b");
      // Floating Hasselblad camera bobbing smoothly
      const bob = Math.round(Math.sin(t * 2.6) * 6);
      px(midX + 22, midY - 24 + bob, 44, 36, C.steelLight);
      pxCircle(midX + 20, midY - 6 + bob, 11, C.ink);
      pxCircle(midX + 20, midY - 6 + bob, 6, C.cyan);
      // Expanding radar/physics scan ring
      const ringR = 14 + ((t * 36) % 62);
      for (let a = 0; a < Math.PI * 2; a += 0.25) {
        px(midX + 22 + Math.cos(a) * ringR, midY - 6 + bob + Math.sin(a) * ringR, 2, 2, C.cyanLight);
      }
    } else if (rig === "biology_cutaway") {
      const layerTop = midY - 64;
      px(24, layerTop, PW - 48, 22, C.bioEpidermis);
      px(24, layerTop + 22, PW - 48, 56, C.bioDermis);
      px(24, layerTop + 78, PW - 48, 56, C.bioMuscle);
      const vy = layerTop + 48;
      px(24, vy, PW - 48, 20, "#450a0a");
      for (let i = 0; i < 16; i++) {
        const bx = 28 + (((t * 44 + i * 22) % (PW - 56)));
        pxCircle(bx, vy + 10 + Math.sin(t * 6 + i) * 3, 4, i % 4 === 0 ? C.bioCell : C.red);
      }
    } else {
      // engineering_cutaway: interlocking gears + reciprocating piston + energy flow
      const spin = t * (1.6 + cfg.index * 0.15);
      pxGear(midX - 42, midY - 8, 26, 10, spin, C.gold, C.ink);
      pxGear(midX + 14, midY - 8, 18, 8, -spin * 1.35 + 0.3, C.cyan, C.ink);
      pxGear(midX + 52, midY + 22, 15, 7, spin * 1.6, C.red, C.ink);
      const slide = Math.round(Math.sin(t * 5.0) * 22);
      px(midX - 66 + slide, midY + 38, 64, 12, C.steelLight);
      px(midX - 66 + slide, midY + 38, 14, 12, C.amber);
    }

    // Blit crisp pixel-art animated foreground sprites nearest-neighbor
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pCanvas, 0, 0, W, H);
    ctx.restore();
  }

  function drawStylizedScene(presetName, t, p) {
    const cx = W / 2;
    const cy = H * (isPortrait ? 0.52 : 0.54);
    const s = isPortrait ? 0.85 : 1.0;

    // Shared kinetic physics parameters (fluid 30fps spring + pendulum)
    const plant = easeOutBack(prog(t, 0.08, 0.72));
    const rodExt = easeOutCubic(prog(t, 0.68, 1.48));
    const swing = t > 1.35 ? (t - 1.35) * 3.1 : 0;

    if (presetName === "glow_sketch") {
      // 1. Pitch-black stage + overhead amber spotlight cone
      ctx.fillStyle = "#050508";
      ctx.fillRect(0, 0, W, H);
      const spot = ctx.createRadialGradient(cx, H * 0.08, 20, cx, cy, H * 0.82);
      spot.addColorStop(0, "rgba(251, 191, 36, 0.24)");
      spot.addColorStop(0.55, "rgba(245, 158, 11, 0.06)");
      spot.addColorStop(1, "rgba(5, 5, 8, 0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);

      // Spotlight cone beam
      ctx.save();
      ctx.fillStyle = "rgba(251, 191, 36, 0.055)";
      ctx.beginPath();
      ctx.moveTo(cx - 80 * s, 0);
      ctx.lineTo(cx + 80 * s, 0);
      ctx.lineTo(cx + 420 * s, H * 0.86);
      ctx.lineTo(cx - 420 * s, H * 0.86);
      ctx.closePath();
      ctx.fill();

      // Dotted glowing floor ring
      const floorY = cy + 210 * s;
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#fbbf24";
      ctx.shadowBlur = 16;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.ellipse(cx, floorY, 320 * s, 54 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Glowing wireframe pole + L-rod + waving flag
      const poleX = cx - 150 * s;
      const poleH = 380 * s * plant;
      const poleTop = floorY - poleH;
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(poleX, floorY);
      ctx.lineTo(poleX, poleTop);
      ctx.stroke();

      const rodLen = 330 * s * rodExt;
      if (rodLen > 4) {
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(poleX, poleTop + 8);
        ctx.lineTo(poleX + rodLen, poleTop + 8);
        ctx.stroke();

        // Neon wireframe flag cloth
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 4;
        ctx.beginPath();
        const segs = 18;
        for (let i = 0; i <= segs; i++) {
          const r = i / segs;
          const x = poleX + 10 + rodLen * r;
          const y = poleTop + 14 + Math.sin(swing - r * 3.4) * 20 * r * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = segs; i >= 0; i--) {
          const r = i / segs;
          const x = poleX + 10 + rodLen * r + Math.sin(swing) * 14 * r * s;
          const y = poleTop + 190 * s + Math.sin(swing - r * 3.4) * 24 * r * s;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(251, 191, 36, 0.10)";
        ctx.fill();
        ctx.stroke();

        // Glowing cyan pendulum velocity arc
        ctx.strokeStyle = "#38bdf8";
        ctx.shadowColor = "#38bdf8";
        ctx.lineWidth = 3;
        ctx.beginPath();
        const arcX = poleX + rodLen * 0.55;
        const arcY = poleTop + 230 * s;
        ctx.arc(arcX, arcY, 55 * s, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        const dotAng = Math.PI * 0.5 + Math.sin(swing) * 0.85;
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(arcX + Math.cos(dotAng) * 55 * s, arcY + Math.sin(dotAng) * 55 * s, 9 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating glowing amber sparks
      ctx.shadowBlur = 10;
      for (let i = 0; i < 22; i++) {
        const sx = ((hash(i * 17) * W + t * (28 + (i % 4) * 12)) % W);
        const sy = ((hash(i * 31) * H - t * (18 + (i % 3) * 9) + H * 10) % H);
        ctx.fillStyle = i % 3 === 0 ? "#38bdf8" : "#fde68a";
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Top-left glowing title tag
      ctx.save();
      ctx.fillStyle = "#fde68a";
      ctx.font = \`800 28px \${FONT_MONO}\`;
      ctx.textAlign = "left";
      ctx.fillText("GLOW SKETCH · " + (cfg.headline || "SAINS 60 DETIK").slice(0, 34), 56, 72);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W - 56, 72);
      ctx.restore();
      return;
    }

    if (presetName === "chalkboard") {
      // Textured dark green chalkboard + wooden frame + chalk tray
      ctx.fillStyle = "#142b20";
      ctx.fillRect(0, 0, W, H);
      // Soft chalk dust smudges
      for (let i = 0; i < 8; i++) {
        const g = ctx.createRadialGradient(hash(i * 19) * W, hash(i * 43) * H, 10, hash(i * 19) * W, hash(i * 43) * H, 260);
        g.addColorStop(0, "rgba(226, 247, 236, 0.045)");
        g.addColorStop(1, "rgba(20, 43, 32, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      // Wooden frame
      const fw = 26;
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = fw * 2;
      ctx.strokeRect(0, 0, W, H);
      ctx.strokeStyle = "#4a2d16";
      ctx.lineWidth = 6;
      ctx.strokeRect(fw, fw, W - fw * 2, H - fw * 2);
      // Chalk pieces on bottom tray
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(W - 280, H - fw - 10, 56, 12);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(W - 210, H - fw - 10, 44, 12);
      ctx.fillStyle = "#fca5a5";
      ctx.fillRect(W - 154, H - fw - 10, 44, 12);

      // Jittered hand-drawn chalk stroke helper (updates at 10fps for authentic boil!)
      const boil = Math.floor(t * 10);
      const chalkLine = (x1, y1, x2, y2, col = "#f1f5f9", lw = 4.5) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        for (let pass = 0; pass < 2; pass++) {
          ctx.globalAlpha = pass === 0 ? 0.92 : 0.45;
          ctx.beginPath();
          const steps = 10;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const jx = (hash(i * 13 + boil + pass * 7) - 0.5) * 4;
            const jy = (hash(i * 29 + boil + pass * 11) - 0.5) * 4;
            const px1 = x1 + (x2 - x1) * u + jx;
            const py1 = y1 + (y2 - y1) * u + jy;
            if (i === 0) ctx.moveTo(px1, py1);
            else ctx.lineTo(px1, py1);
          }
          ctx.stroke();
        }
        ctx.restore();
      };

      const floorY = cy + 205 * s;
      // Sketchy lunar curve
      chalkLine(cx - 380 * s, floorY + 12, cx + 380 * s, floorY - 6, "#a7f3d0", 4);
      // Pole & L-rod drawn progressively
      const poleX = cx - 160 * s;
      const poleTop = floorY - 360 * s * plant;
      chalkLine(poleX, floorY, poleX, poleTop, "#f8fafc", 6);
      const rodLen = 320 * s * rodExt;
      if (rodLen > 6) {
        chalkLine(poleX, poleTop + 10, poleX + rodLen, poleTop + 10, "#fde047", 5);
        // Hand-drawn wavy chalk flag
        ctx.save();
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const r = i / 14;
          const x = poleX + 8 + rodLen * r;
          const y = poleTop + 16 + Math.sin(swing - r * 3.1) * 18 * r * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = 14; i >= 0; i--) {
          const r = i / 14;
          const x = poleX + 8 + rodLen * r + Math.sin(swing) * 12 * r * s;
          const y = poleTop + 178 * s + Math.sin(swing - r * 3.1) * 20 * r * s;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        // Diagonal chalk stripes inside flag
        for (let k = 1; k <= 4; k++) {
          const sx = poleX + 16 + (rodLen * k) / 5;
          chalkLine(sx, poleTop + 32, sx + 14, poleTop + 160 * s, "rgba(248,250,252,0.5)", 3);
        }
        ctx.restore();
      }

      // Handwritten chalk annotations popping in
      ctx.save();
      ctx.font = \`italic 800 32px \${FONT_MONO}\`;
      ctx.textAlign = "left";
      if (t > 0.7) {
        ctx.globalAlpha = prog(t, 0.7, 1.1);
        ctx.fillStyle = "#fde047";
        ctx.fillText("← TIANG L (PENOPANG)", poleX + rodLen + 22, poleTop + 20);
      }
      if (t > 1.6) {
        ctx.globalAlpha = prog(t, 1.6, 2.0);
        ctx.fillStyle = "#a7f3d0";
        ctx.fillText("VAKUM = 0 HAMBATAN UDARA", cx - 360 * s, floorY - 380 * s);
      }
      if (t > 2.4) {
        ctx.globalAlpha = prog(t, 2.4, 2.9);
        ctx.fillStyle = "#fca5a5";
        ctx.fillText("F = m · a  (PENDULUM)", cx + 110 * s, floorY - 70 * s);
      }
      ctx.restore();

      // Chalkboard header
      ctx.save();
      ctx.fillStyle = "#e2f7ec";
      ctx.font = \`800 30px \${FONT_MONO}\`;
      ctx.textAlign = "left";
      ctx.fillText("CHALKBOARD 101 · " + (cfg.headline || "SAINS 60 DETIK").slice(0, 32), 56, 76);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(226,247,236,0.7)";
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W - 56, 76);
      ctx.restore();
      return;
    }

    if (presetName === "flat_vector") {
      // Kurzgesagt-inspired modern lineless flat vector night scene
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#0b112e");
      bgGrad.addColorStop(1, "#1e1b4b");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Soft translucent spotlight diagonal beams
      ctx.fillStyle = "rgba(99, 102, 241, 0.14)";
      ctx.beginPath();
      ctx.moveTo(W * 0.25, 0);
      ctx.lineTo(W * 0.62, 0);
      ctx.lineTo(W * 0.44, H);
      ctx.lineTo(W * 0.06, H);
      ctx.closePath();
      ctx.fill();

      // Twinkling geometric diamond stars
      for (let i = 0; i < 20; i++) {
        const sx = hash(i * 23) * W;
        const sy = hash(i * 53) * H * 0.58;
        const r = (4 + (i % 3) * 3) * (0.7 + 0.3 * Math.sin(t * 4 + i));
        ctx.fillStyle = i % 3 === 0 ? "#38bdf8" : "#f8fafc";
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + r, sy);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - r, sy);
        ctx.closePath();
        ctx.fill();
      }

      // Flat vector Earth floating top-right
      const ex = W * 0.78, ey = H * 0.24 + Math.sin(t * 1.6) * 10;
      ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
      ctx.beginPath();
      ctx.arc(ex, ey, 96 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.arc(ex, ey, 72 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#22c55e";
      roundRect(ctx, ex - 44 * s, ey - 22 * s, 52 * s, 26 * s, 12);
      ctx.fill();
      roundRect(ctx, ex + 4 * s, ey + 10 * s, 42 * s, 22 * s, 10);
      ctx.fill();

      // Layered curved lunar hills (no outlines!)
      const floorY = cy + 200 * s;
      ctx.fillStyle = "#312e81";
      ctx.beginPath();
      ctx.moveTo(0, floorY + 20);
      ctx.quadraticCurveTo(W * 0.3, floorY - 70 * s, W * 0.65, floorY + 10);
      ctx.quadraticCurveTo(W * 0.85, floorY + 50, W, floorY - 20);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.moveTo(0, floorY + 40);
      ctx.quadraticCurveTo(W * 0.5, floorY - 30 * s, W, floorY + 55);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // Soft floor shadow
      ctx.fillStyle = "rgba(2, 6, 23, 0.45)";
      ctx.beginPath();
      ctx.ellipse(cx - 110 * s, floorY + 14, 90 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flat vector pole + L-rod + vibrant coral/orange waving flag
      const poleX = cx - 140 * s;
      const poleH = 365 * s * plant;
      const poleTop = floorY + 12 - poleH;
      ctx.fillStyle = "#e2e8f0";
      roundRect(ctx, poleX, poleTop, 16 * s, poleH, 8);
      ctx.fill();

      const rodLen = 320 * s * rodExt;
      if (rodLen > 8) {
        ctx.fillStyle = "#fbbf24";
        roundRect(ctx, poleX + 8, poleTop + 8, rodLen, 14 * s, 7);
        ctx.fill();

        // Smooth lineless waving flag
        ctx.beginPath();
        for (let i = 0; i <= 18; i++) {
          const r = i / 18;
          const x = poleX + 18 + (rodLen - 12) * r;
          const y = poleTop + 24 + Math.sin(swing - r * 3.0) * 18 * r * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = 18; i >= 0; i--) {
          const r = i / 18;
          const x = poleX + 18 + (rodLen - 12) * r + Math.sin(swing) * 14 * r * s;
          const y = poleTop + 195 * s + Math.sin(swing - r * 3.0) * 20 * r * s;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = "#f97316";
        ctx.fill();

        // Blue geometric canton accent
        ctx.fillStyle = "#38bdf8";
        roundRect(ctx, poleX + 20, poleTop + 26, 108 * s * rodExt, 84 * s, 6);
        ctx.fill();
      }

      // Clean modern vector header pill
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 56, 0.82)";
      roundRect(ctx, 48, 44, 560, 58, 29);
      ctx.fill();
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(82, 73, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = \`800 24px \${FONT_UI}\`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText((cfg.headline || "FLAT VECTOR EXPLAINER").slice(0, 32), 108, 74);
      ctx.restore();
      return;
    }

    if (presetName === "minimal_line") {
      // Pure black background + ultra-thin silver perspective floor grid + 1 glowing white focal object
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);

      const horizonY = cy + 70 * s;
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
      ctx.lineWidth = 1.5;
      // Horizontal receding perspective lines
      for (let i = 0; i <= 7; i++) {
        const y = horizonY + Math.pow(i / 7, 1.7) * (H - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      // Radial converging floor lines
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 70, horizonY);
        ctx.lineTo(cx + i * 320, H);
        ctx.stroke();
      }

      // Minimalist white wireframe pole & orbital reference circle
      const floorY = cy + 205 * s;
      const poleX = cx - 140 * s;
      const poleTop = floorY - 370 * s * plant;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(poleX, floorY);
      ctx.lineTo(poleX, poleTop);
      ctx.stroke();

      // Faint architectural reference circle
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + 20 * s, cy - 30 * s, 210 * s, 0, Math.PI * 2);
      ctx.stroke();

      const rodLen = 320 * s * rodExt;
      if (rodLen > 6) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(poleX, poleTop + 8);
        ctx.lineTo(poleX + rodLen, poleTop + 8);
        ctx.stroke();

        // Single solid glowing pure-white focal object (waving flag)
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 26;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        for (let i = 0; i <= 18; i++) {
          const r = i / 18;
          const x = poleX + 10 + rodLen * r;
          const y = poleTop + 18 + Math.sin(swing - r * 3.2) * 18 * r * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = 18; i >= 0; i--) {
          const r = i / 18;
          const x = poleX + 10 + rodLen * r + Math.sin(swing) * 12 * r * s;
          const y = poleTop + 188 * s + Math.sin(swing - r * 3.2) * 20 * r * s;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Minimalist monospace coordinate readout
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = \`600 20px \${FONT_MONO}\`;
      ctx.textAlign = "left";
      ctx.fillText("01 // " + (cfg.headline || "MINIMAL LINE").slice(0, 34).toUpperCase(), 56, 68);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(148,163,184,0.75)";
      ctx.fillText("ATM: 0.00  ·  T+" + t.toFixed(2) + "s", W - 56, 68);
      ctx.restore();
    }
  }

  window.renderAt = (t) => {
    ctx.save();
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const isBio = cfg.preset === "biology_cutaway";
    const isCustomStyle = ["glow_sketch", "chalkboard", "flat_vector", "minimal_line"].includes(cfg.preset);
    const p = clamp(t / window.TOTAL);

    if (isCustomStyle) {
      drawStylizedScene(cfg.preset, t, p);
      drawBadgesAndCallouts(t);
      drawKaraokeCaptions(t, cfg.preset === "minimal_line");
      // Subtle entrance/exit fade
      const fi = prog(t, 0, 0.25);
      if (fi < 1) {
        ctx.fillStyle = \`rgba(0,0,0,\${(1 - fi).toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
      }
      const fo = prog(t, window.TOTAL - 0.2, window.TOTAL);
      if (fo > 0) {
        ctx.fillStyle = \`rgba(0,0,0,\${(fo * 0.7).toFixed(3)})\`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
      return;
    }

    // 1) Fluid Camera Stage (AI 8-bit still with smooth sub-pixel pan/zoom, OR procedural fallback)
    if (bgImg) {
      ctx.fillStyle = isBio ? C.bioBg : C.bg;
      ctx.fillRect(0, 0, W, H);
      const { zoom, panX, panY } = computeCamera(cfg.motion, p, t, cfg.index);
      const arImg = bgImg.naturalWidth / Math.max(1, bgImg.naturalHeight);
      const arCan = W / H;
      let dw = W * zoom, dh = H * zoom;
      if (arImg > arCan) { dh = H * zoom; dw = dh * arImg; }
      else { dw = W * zoom; dh = dw / arImg; }
      const dx = (W - dw) / 2 + panX;
      const dy = (H - dh) / 2 + panY;

      ctx.save();
      // Smooth interpolation prevents 1px stair-stepping jitter during slow Ken Burns
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      ctx.restore();

      // Subtle diagonal specular sweep for depth
      const sweepX = ((t * 280) % (W + 700)) - 350;
      const grad = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, H);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, isBio ? "rgba(244,114,182,0.06)" : "rgba(56,189,248,0.07)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Crisp retro CRT scanlines + edge vignette (dimmed slightly so animated foreground sprites pop!)
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      for (let sy = 0; sy < H; sy += 6) ctx.fillRect(0, sy, W, 2);
      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.18, W / 2, H / 2, W * 0.72);
      vig.addColorStop(0, "rgba(6,12,26,0.38)");
      vig.addColorStop(1, "rgba(4,8,18,0.72)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = isBio ? C.bioBg : C.bg;
      ctx.fillRect(0, 0, W, H);
      if (!isBio) {
        ctx.fillStyle = C.grid;
        for (let x = 0; x < W; x += 48) ctx.fillRect(x, 0, 2, H);
        for (let y = 0; y < H; y += 48) ctx.fillRect(0, y, W, 2);
      }
    }

    // 1B) Multi-layer Animated 8-Bit Foreground Sprites (moves with story & synced to SFX!)
    if (!cfg.procedural || cfg.procedural.type !== "viral_hook") {
      drawAnimatedSpriteRig(cfg.rig || (isBio ? "biology_cutaway" : "engineering_cutaway"), t, p);
    }

    // 2) Ambient drifting pixel sparks (keeps every frame alive)
    for (let i = 0; i < 18; i++) {
      const pxX = ((hash(i + cfg.index * 19) * W + t * (22 + (i % 4) * 10)) % W);
      const pxY = ((hash(i + 73) * H - t * (14 + (i % 3) * 8) + H * 10) % H);
      ctx.fillStyle = i % 2 === 0 ? "rgba(56,189,248,0.28)" : "rgba(251,191,36,0.26)";
      ctx.fillRect(Math.round(pxX), Math.round(pxY), 6, 6);
    }

    // 3) Microscope scanner reticle (when beat.microscope === true)
    if (cfg.microscope) {
      const mPad = isPortrait ? 64 : 110;
      const mLen = 46;
      ctx.save();
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 4;
      const corners = [
        [mPad, mPad + 140, 1, 1],
        [W - mPad, mPad + 140, -1, 1],
        [mPad, H - mPad - 120, 1, -1],
        [W - mPad, H - mPad - 120, -1, -1],
      ];
      corners.forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * mLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * mLen);
        ctx.stroke();
      });
      // Laser scanline moving smoothly top->bottom
      const scanY = (mPad + 140) + ((t * 140) % (H - mPad * 2 - 260));
      ctx.fillStyle = "rgba(56,189,248,0.22)";
      ctx.fillRect(mPad, scanY, W - mPad * 2, 4);
      ctx.restore();
    }

    // 4) Procedural overlays (viral_hook / stat_bars) + badges & callouts
    drawProceduralOverlay(cfg.procedural, t, isBio);
    drawBadgesAndCallouts(t);

    // 5) High-Res HUD & Spring-Animated Step Banner
    if (isBio) {
      const stageLabels = ["▶ 9 SEC", "▶▶ 1 MIN", "▶▶ 1 HR", "▶▶ DAY 1", "▶▶ DAY 3"];
      const badgeText = stageLabels[cfg.index % stageLabels.length];
      const slide = easeOutBack(prog(t, 0.04, 0.4));
      ctx.save();
      ctx.translate((1 - slide) * -40, 0);
      ctx.fillStyle = "rgba(0,0,0,0.72)";
      ctx.fillRect(42, 46, 270, 62);
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 46, 270, 62);
      ctx.fillStyle = C.white;
      ctx.font = \`900 32px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, 42 + 135, 78);
      ctx.restore();

      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.font = \`700 22px \${FONT_MONO}\`;
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W - 44, 78);
    } else {
      // Compact top Telemetry HUD with live oscilloscope wave
      const hudH = isPortrait ? 116 : 92;
      ctx.fillStyle = "rgba(9,18,36,0.86)";
      ctx.fillRect(36, 28, W - 72, hudH);
      ctx.strokeStyle = C.steelDark;
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 28, W - 72, hudH);

      // Yellow speed badge
      ctx.fillStyle = C.gold;
      ctx.fillRect(54, 44, 210, 40);
      ctx.fillStyle = C.ink;
      ctx.font = \`900 24px \${FONT_MONO}\`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(["4x SLOWER", "8x SLOWER", "16x SLOWER", "32x SLOWER"][cfg.index % 4], 54 + 105, 65);

      // Live animated oscilloscope waveform in center-left of HUD
      ctx.save();
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const waveX = 290, waveW = isPortrait ? 220 : 340, waveY = 28 + hudH / 2;
      for (let wx = 0; wx <= waveW; wx += 8) {
        const wy = waveY + Math.sin(wx * 0.055 + t * 11) * 14 * Math.sin((wx / waveW) * Math.PI);
        if (wx === 0) ctx.moveTo(waveX + wx, wy);
        else ctx.lineTo(waveX + wx, wy);
      }
      ctx.stroke();
      ctx.restore();

      // Right step counter + watermark
      ctx.textAlign = "right";
      ctx.fillStyle = C.cyanLight;
      ctx.font = \`800 20px \${FONT_MONO}\`;
      ctx.fillText("STEP " + String(cfg.index + 1).padStart(2, "0") + "/" + String(cfg.totalBeats).padStart(2, "0"), W - 56, 56);
      ctx.fillStyle = "#94a3b8";
      ctx.font = \`700 20px \${FONT_MONO}\`;
      ctx.fillText(cfg.watermark || "@SAINS60DETIK", W - 56, 86);

      // Spring slide-in Industrial Step Banner (hidden on full-stage viral_hook beats so it never overlaps)
      if (!cfg.procedural || cfg.procedural.type !== "viral_hook") {
        const by = 28 + hudH + 16;
        const bh = isPortrait ? 114 : 92;
        const ap = easeOutBack(prog(t, 0.04, 0.44));
        ctx.save();
        ctx.translate((1 - ap) * -60, 0);
        ctx.globalAlpha = clamp(prog(t, 0.02, 0.25));
        ctx.fillStyle = "rgba(244, 239, 226, 0.95)";
        ctx.fillRect(52, by, Math.min(W - 104, isPortrait ? W - 104 : 880), bh);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 4;
        ctx.strokeRect(52, by, Math.min(W - 104, isPortrait ? W - 104 : 880), bh);

        ctx.fillStyle = C.red;
        ctx.beginPath();
        ctx.arc(104, by + bh / 2, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.white;
        ctx.font = \`900 30px \${FONT_MONO}\`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(cfg.index + 1), 104, by + bh / 2 + 2);

        ctx.textAlign = "left";
        ctx.fillStyle = C.ink;
        ctx.font = \`900 \${isPortrait ? 30 : 32}px \${FONT_UI}\`;
        ctx.fillText((cfg.headline || cfg.episodeTitle || "SAINS 60 DETIK").slice(0, 42), 150, by + bh * 0.36);
        ctx.fillStyle = "#b91c1c";
        ctx.font = \`800 21px \${FONT_MONO}\`;
        ctx.fillText((cfg.subline || "BEDAH MEKANISME · 8-BIT").slice(0, 52), 150, by + bh * 0.72);
        ctx.restore();
      }
    }

    // 6) Word-by-word karaoke caption synced to VO
    drawKaraokeCaptions(t, isBio);

    // 7) Snappy pixel-bar wipe-in (0.00-0.22s) & subtle beat fade-out (last 0.16s)
    const wipeIn = prog(t, 0, 0.22);
    if (wipeIn < 1) {
      const bars = 8;
      const barH = Math.ceil(H / bars);
      ctx.fillStyle = isBio ? C.bioBg : C.bg;
      for (let b = 0; b < bars; b++) {
        const local = easeOutCubic(clamp((wipeIn - b * 0.04) / 0.68));
        const remW = W * (1 - local);
        if (remW > 0) ctx.fillRect(W - remW, b * barH, remW, barH + 1);
      }
    }
    const fadeOut = prog(t, window.TOTAL - 0.16, window.TOTAL);
    if (fadeOut > 0) {
      ctx.fillStyle = \`rgba(9,14,28,\${(fadeOut * 0.55).toFixed(3)})\`;
      ctx.fillRect(0, 0, W, H);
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
let cursorSec = 0;
allBeats.forEach((b, idx) => {
  const dur = Math.max(1.5, Number(b.duration || 4));
  const fileName = `long-${String(idx + 1).padStart(2, "0")}.html`;
  const stillFile = `scene_${String(idx + 1).padStart(2, "0")}.png`;
  const has8BitStill = fs.existsSync(path.join(imagesOutDir, stillFile));
  const beatWords = sliceWordsForWindow(masterWords, cursorSec, cursorSec + dur);

  writeSceneHtml(fileName, {
    width: 1920,
    height: 1080,
    duration: dur,
    index: idx,
    totalBeats: allBeats.length,
    preset,
    rig: detectSceneRig(b, preset),
    motion: b.motion || null,
    microscope: Boolean(b.microscope),
    procedural: b.visual?.kind === "procedural" ? b.visual.procedural : null,
    badges: b.badges || [],
    callouts: b.callouts || [],
    bgImage: has8BitStill ? `../images/${stillFile}` : null,
    words: beatWords,
    episodeTitle: episode.title || episode.id,
    headline: b.chapter?.line1 || b._modTitle || episode.title || episode.id,
    subline: b.chapter?.line2 || (b.badges?.[0]?.text) || "SAINS 60 DETIK · 8-BIT",
    narration: b.narration || "",
    watermark: episode.watermark ? `@${episode.watermark.replace(/\s+/g, "")}` : "@SAINS60DETIK",
  });
  longScenes.push(`scenes/${fileName}`);
  cursorSec += dur;
});

const longProject = {
  fps: 30,
  scenes: longScenes,
  audio: buildTrackAudio(episode.audio?.vo || "audio/vo_master.mp3", episode.audio?.sfx || "audio/sfx_master.wav", episode.audio?.bgm),
};
fs.writeFileSync(path.join(buildDir, "project.json"), JSON.stringify(longProject, null, 2) + "\n", "utf8");
console.log(`✅ Built fluid motlab 16:9 Long-Form: build_motlab/project.json (${longScenes.length} scenes, preset=${preset}, words=${masterWords.length})`);

// 2. Per-module 9:16 Shorts (1080x1920) -> build_motlab/project-short-<modId>.json
let globalBeatCursor = (episode.intro?.beats || []).length;
let globalSecCursor = (episode.intro?.beats || []).reduce((a, b) => a + Math.max(1.5, Number(b.duration || 4)), 0);

for (const mod of episode.modules || []) {
  if (!mod.beats?.length) continue;
  const shortScenes = [];
  let modSecCursor = globalSecCursor;
  mod.beats.forEach((b, idx) => {
    const dur = Math.max(1.5, Number(b.duration || 4));
    const fileName = `short-${mod.id}-${String(idx + 1).padStart(2, "0")}.html`;
    const stillFile = `scene_${String(globalBeatCursor + idx + 1).padStart(2, "0")}.png`;
    const has8BitStill = fs.existsSync(path.join(imagesOutDir, stillFile));
    const beatWords = sliceWordsForWindow(masterWords, modSecCursor, modSecCursor + dur);

    writeSceneHtml(fileName, {
      width: 1080,
      height: 1920,
      duration: dur,
      index: idx,
      totalBeats: mod.beats.length,
      preset,
      rig: detectSceneRig(b, preset),
      motion: b.motion || null,
      microscope: Boolean(b.microscope),
      procedural: b.visual?.kind === "procedural" ? b.visual.procedural : null,
      badges: b.badges || [],
      callouts: b.callouts || [],
      bgImage: has8BitStill ? `../images/${stillFile}` : null,
      words: beatWords,
      episodeTitle: mod.title || episode.title,
      headline: b.chapter?.line1 || mod.title || episode.title,
      subline: b.chapter?.line2 || (b.badges?.[0]?.text) || "SAINS 60 DETIK · SHORTS",
      narration: b.narration || "",
      watermark: episode.watermark ? `@${episode.watermark.replace(/\s+/g, "")}` : "@SAINS60DETIK",
    });
    shortScenes.push(`scenes/${fileName}`);
    modSecCursor += dur;
  });
  globalBeatCursor += mod.beats.length;
  globalSecCursor = modSecCursor;

  const shortProj = {
    fps: 30,
    scenes: shortScenes,
    audio: buildTrackAudio(mod.audio_vo || `audio/vo_${mod.id}.mp3`, `audio/sfx_${mod.id}.wav`, episode.audio?.bgm),
  };
  const outName = `project-short-${mod.id}.json`;
  fs.writeFileSync(path.join(buildDir, outName), JSON.stringify(shortProj, null, 2) + "\n", "utf8");
  console.log(`✅ Built fluid motlab 9:16 Short: build_motlab/${outName} (${shortScenes.length} scenes)`);
}
