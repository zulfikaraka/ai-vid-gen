#!/usr/bin/env node
/**
 * Procedural Auto-SFX Generator (0 credits) for Sains 60 Detik episodes.
 * Reads episodes/<id>/episode.json and generates:
 *   - audio/sfx_master.wav          (synced to full Long-Form timeline)
 *   - audio/sfx_<moduleId>.wav      (synced to each standalone Short/Reel)
 *
 * Works for both Mode A (hyperframes_3d) and Mode B (motlab_8bit).
 * Levels are pre-ducked so VO always stays dominant and crystal clear.
 *
 * Usage:
 *   node scripts/sfx_generate.mjs episodes/<id>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

const epArg = process.argv[2];
if (!epArg) {
  console.error("Usage: node scripts/sfx_generate.mjs episodes/<id>");
  process.exit(1);
}

const epDir = path.isAbsolute(epArg) ? epArg : path.resolve(PROJECT_ROOT, epArg);
const epJsonPath = path.join(epDir, "episode.json");
if (!fs.existsSync(epJsonPath)) {
  console.error(`episode.json tidak ditemukan di ${epDir}`);
  process.exit(1);
}

const episode = JSON.parse(fs.readFileSync(epJsonPath, "utf8"));
const audioDir = path.join(epDir, "audio");
fs.mkdirSync(audioDir, { recursive: true });

const is8Bit = episode.engine === "motlab_8bit";
const SR = 44100;

function createMixer(durationSec) {
  const N = Math.max(SR, Math.ceil(durationSec * SR));
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  let seed = 424242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  const add = (i, l, r = l) => {
    if (i < 0 || i >= N) return;
    L[i] += l;
    R[i] += r;
  };

  // 1) Low cinematic sub-boom (hook / dramatic reveal)
  const addSubBoom = (t0, gain = 0.28) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(0.55 * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const env = Math.min(1, u / 0.015) * Math.exp(-u * 6.5);
      const freq = 92 * Math.exp(-u * 2.2) + 36;
      const s = Math.sin(2 * Math.PI * freq * u) * env * gain;
      add(start + j, s, s);
    }
  };

  // 2) Soft filtered air whoosh (scene / chapter transition)
  const addWhoosh = (t0, dur = 0.38, gain = 0.16) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    let lp = 0;
    for (let j = 0; j < len; j++) {
      const u = j / len;
      const env = Math.sin(Math.PI * u) ** 1.6;
      const alpha = 0.03 + 0.18 * Math.sin(Math.PI * u);
      lp = lp * (1 - alpha) + rand() * alpha;
      const pan = 0.8 + 0.4 * u;
      add(start + j, lp * env * gain * (1.4 - pan * 0.4), lp * env * gain * pan * 0.9);
    }
  };

  // 3) Crisp UI pop / tech tick (badges, callouts, charts, HUD)
  const addTechTick = (t0, freq = 880, gain = 0.14) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(0.09 * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const env = Math.exp(-u * 48);
      const wave = is8Bit
        ? Math.sign(Math.sin(2 * Math.PI * freq * u)) * 0.45 + Math.sin(2 * Math.PI * freq * u) * 0.55
        : Math.sin(2 * Math.PI * freq * u);
      const s = wave * env * gain;
      add(start + j, s, s);
    }
  };

  // 4) Mechanical click / snap accent (for cutaway / microscope / 8-bit mechanisms)
  const addMechClick = (t0, gain = 0.22) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(0.14 * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const click = Math.exp(-u * 150) * rand() * 0.6;
      const ring = (Math.sin(2 * Math.PI * 1650 * u) * 0.5 + Math.sin(2 * Math.PI * 2880 * u) * 0.3) * Math.exp(-u * 30);
      const s = (click + ring) * gain;
      add(start + j, s, s);
    }
  };

  // 5) Subtle harmonic chime (chapter title / conclusion)
  const addChime = (t0, baseFreq = 523.25, gain = 0.12) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(0.45 * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const env = Math.min(1, u / 0.01) * Math.exp(-u * 7.5);
      const s =
        (Math.sin(2 * Math.PI * baseFreq * u) * 0.6 +
          Math.sin(2 * Math.PI * baseFreq * 1.5 * u) * 0.3 +
          Math.sin(2 * Math.PI * baseFreq * 2 * u) * 0.1) *
        env *
        gain;
      add(start + j, s, s);
    }
  };

  // 6) Camera mechanical shutter double-click (aperture / photo scenes)
  const addShutterClick = (t0, gain = 0.22) => {
    addMechClick(t0, gain);
    addMechClick(t0 + 0.075, gain * 0.72);
  };

  // 7) Rising servo / L-rod telescoping whir (8-bit mechanical motion)
  const addServoExtend = (t0, dur = 0.45, gain = 0.13) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const frac = j / len;
      const env = Math.sin(Math.PI * frac) ** 0.8;
      const freq = 220 + frac * 540;
      const sq = Math.sign(Math.sin(2 * Math.PI * freq * u)) * 0.35 + Math.sin(2 * Math.PI * freq * u) * 0.65;
      add(start + j, sq * env * gain, sq * env * gain);
    }
  };

  // 8) Retro 8-bit laser / scanner ray sweep (light rays, shadow trace, microscope)
  const addLaserSweep = (t0, dur = 0.32, gain = 0.12) => {
    const start = Math.floor(t0 * SR);
    const len = Math.floor(dur * SR);
    for (let j = 0; j < len; j++) {
      const u = j / SR;
      const frac = j / len;
      const env = Math.sin(Math.PI * frac);
      const freq = 1150 - frac * 620;
      const wave = Math.sign(Math.sin(2 * Math.PI * freq * u)) * 0.4 + Math.sin(2 * Math.PI * freq * u) * 0.6;
      add(start + j, wave * env * gain, wave * env * gain);
    }
  };

  // 9) Ascending 8-bit arpeggio blip (stat bars / myth chips pop-in)
  const addBarBlip = (t0, stepIdx = 0, gain = 0.13) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    addTechTick(t0, notes[stepIdx % notes.length], gain);
  };

  const writeWav = (outPath) => {
    const dataBytes = N * 4;
    const buf = Buffer.alloc(44 + dataBytes);
    buf.write("RIFF", 0);
    buf.writeUInt32LE(36 + dataBytes, 4);
    buf.write("WAVE", 8);
    buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(SR, 24);
    buf.writeUInt32LE(SR * 4, 28);
    buf.writeUInt16LE(4, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(dataBytes, 40);
    for (let i = 0; i < N; i++) {
      const sl = Math.max(-0.92, Math.min(0.92, L[i]));
      const sr = Math.max(-0.92, Math.min(0.92, R[i]));
      buf.writeInt16LE(Math.round(sl * 32767), 44 + i * 4);
      buf.writeInt16LE(Math.round(sr * 32767), 44 + i * 4 + 2);
    }
    fs.writeFileSync(outPath, buf);
  };

  return {
    addSubBoom,
    addWhoosh,
    addTechTick,
    addMechClick,
    addChime,
    addShutterClick,
    addServoExtend,
    addLaserSweep,
    addBarBlip,
    writeWav,
  };
}

function detectSceneRig(beat) {
  const txt = `${beat.chapter?.line1 || ""} ${beat.chapter?.line2 || ""} ${beat.narration || ""} ${beat.visual?.prompt || ""}`.toLowerCase();
  if (/(molekul|gesekan atmosfer|berudara|dibanding|split.*comparison|drag)/.test(txt)) return "vacuum_vs_air";
  if (/(bendera|tiang|pendulum|flag|berkibar|inersia)/.test(txt)) return "lunar_flag_pendulum";
  if (/(bintang|exposure|eksposur|kamera|hasselblad|lensa|shutter|aperture|gelap|silau)/.test(txt)) return "camera_exposure";
  if (/(bayangan|shadow|kontur|kawah|berbukit|sejajar|perspektif|wide-angle|lereng)/.test(txt)) return "shadow_terrain";
  if (/(apollo|bulan|1969|astronot|rekayasa studio)/.test(txt)) return "apollo_overview";
  return episode.pixelPreset === "biology_cutaway" ? "biology_cutaway" : "engineering_cutaway";
}

function renderTrackForBeats(beats, outPath) {
  const totalDur = beats.reduce((acc, b) => acc + Math.max(0.5, Number(b.duration || 4)), 0);
  const mx = createMixer(totalDur);
  let cursor = 0;

  beats.forEach((beat, idx) => {
    const dur = Math.max(0.5, Number(beat.duration || 4));
    const kind = beat.visual?.kind || "";
    const procType = beat.visual?.procedural?.type || "";
    const rig = detectSceneRig(beat);

    if (idx === 0) {
      mx.addSubBoom(0.05, 0.26);
      mx.addWhoosh(0.08, 0.35, 0.14);
    } else if (beat.chapter) {
      mx.addWhoosh(Math.max(0, cursor - 0.12), 0.36, 0.15);
      mx.addChime(cursor + 0.04, is8Bit ? 659.25 : 523.25, 0.11);
    } else {
      mx.addWhoosh(Math.max(0, cursor - 0.08), 0.26, 0.09);
    }

    // Object-motion synced SFX for Mode 8-bit sprites
    if (is8Bit) {
      if (rig === "lunar_flag_pendulum") {
        mx.addServoExtend(cursor + 0.65, 0.55, 0.12);
        mx.addMechClick(cursor + 1.45, 0.18);
        for (let t = 2.2; t < dur - 0.8; t += 2.1) {
          mx.addWhoosh(cursor + t, 0.28, 0.09);
        }
      } else if (rig === "vacuum_vs_air") {
        mx.addTechTick(cursor + 0.7, 680, 0.1);
        mx.addTechTick(cursor + 1.3, 740, 0.09);
        mx.addLaserSweep(cursor + 2.4, 0.35, 0.1);
        if (dur > 5) mx.addWhoosh(cursor + 4.4, 0.3, 0.09);
      } else if (rig === "camera_exposure") {
        mx.addServoExtend(cursor + 0.55, 0.35, 0.1);
        mx.addShutterClick(cursor + 1.5, 0.22);
        mx.addBarBlip(cursor + 2.6, 1, 0.11);
        if (dur > 5.5) mx.addShutterClick(cursor + 4.6, 0.18);
      } else if (rig === "shadow_terrain") {
        mx.addLaserSweep(cursor + 0.45, 0.42, 0.11);
        mx.addTechTick(cursor + 1.65, 920, 0.11);
        if (dur > 4.8) mx.addLaserSweep(cursor + 3.6, 0.36, 0.1);
      } else if (rig === "apollo_overview") {
        mx.addShutterClick(cursor + 1.6, 0.2);
        if (dur > 5) mx.addLaserSweep(cursor + 3.8, 0.32, 0.09);
      } else {
        mx.addServoExtend(cursor + 0.5, 0.32, 0.09);
        mx.addMechClick(cursor + Math.min(dur * 0.45, 1.8), 0.16);
      }
    } else if (beat.microscope) {
      mx.addMechClick(cursor + Math.min(dur * 0.45, 1.4), 0.14);
    }

    if (procType === "viral_hook") {
      mx.addBarBlip(cursor + 0.55, 0, 0.12);
      mx.addBarBlip(cursor + 0.8, 1, 0.12);
      mx.addBarBlip(cursor + 1.05, 2, 0.12);
    } else if (procType === "stat_bars") {
      const items = beat.visual?.procedural?.items || [];
      items.slice(0, 4).forEach((_, si) => {
        mx.addBarBlip(cursor + 0.3 + si * 0.26, si, 0.12);
      });
    } else if (beat.theme === "cutaway") {
      mx.addTechTick(cursor + 0.35, 988, 0.1);
    }

    if (Array.isArray(beat.badges) && beat.badges.length > 0) {
      beat.badges.slice(0, 3).forEach((_, bi) => {
        mx.addTechTick(cursor + 0.5 + bi * 0.35, 784 + bi * 110, 0.09);
      });
    }
    if (kind === "veo_video") {
      mx.addSubBoom(cursor + 0.05, 0.16);
    }

    cursor += dur;
  });

  // Subtle closing chime
  mx.addChime(Math.max(0, totalDur - 0.65), 659.25, 0.1);
  mx.writeWav(outPath);
  return totalDur;
}

const allBeats = [
  ...(episode.intro?.beats || []),
  ...(episode.modules || []).flatMap((m) => m.beats || []),
  ...(episode.outro?.beats || []),
];

if (allBeats.length === 0) {
  console.error("Tidak ada beats di episode.json. Buat script terlebih dahulu.");
  process.exit(1);
}

const masterPath = path.join(audioDir, "sfx_master.wav");
const masterDur = renderTrackForBeats(allBeats, masterPath);
console.log(`✅ Generated audio/sfx_master.wav (${masterDur.toFixed(2)}s, mode=${is8Bit ? "8bit" : "3d"})`);

for (const mod of episode.modules || []) {
  if (!mod.beats?.length) continue;
  const modPath = path.join(audioDir, `sfx_${mod.id}.wav`);
  const modDur = renderTrackForBeats(mod.beats, modPath);
  console.log(`✅ Generated audio/sfx_${mod.id}.wav (${modDur.toFixed(2)}s)`);
}

// Save reference in episode.json
episode.audio = episode.audio || {};
episode.audio.sfx = "audio/sfx_master.wav";
fs.writeFileSync(epJsonPath, JSON.stringify(episode, null, 2) + "\n", "utf8");
console.log("✅ Updated episode.json with audio.sfx");
