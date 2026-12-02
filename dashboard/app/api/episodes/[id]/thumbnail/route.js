import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EPISODES_DIR, PROJECT_ROOT, getEpisode, safeId } from "@/lib/store";

const WORKSPACE_ROOT = path.resolve(PROJECT_ROOT, "..");
const jobs = globalThis.__thumbJobs || (globalThis.__thumbJobs = new Map());

function resolvePython() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const userProfile = process.env.USERPROFILE || "";
  const candidates = [
    process.env.HERMES_PY,
    path.join(PROJECT_ROOT, ".venv", "Scripts", "python.exe"),
    localAppData ? path.join(localAppData, "hermes", "hermes-agent", "venv", "Scripts", "python.exe") : "",
    path.resolve(PROJECT_ROOT, "..", "omnivoice", ".venv", "Scripts", "python.exe"),
    userProfile ? path.join(userProfile, ".local", "bin", "python3.11.exe") : "",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "python";
}

function lintTitleAndThumb(title, thumb) {
  const linterPath = path.join(WORKSPACE_ROOT, ".agents", "skills", "yt-package", "title.py");
  if (!fs.existsSync(linterPath) || !title) return null;
  const pyBin = resolvePython();
  const args = [linterPath, "--title", title, "--json"];
  if (thumb && thumb.trim()) args.push("--thumb", thumb.trim());
  const r = spawnSync(pyBin, args, { encoding: "utf8", windowsHide: true, timeout: 10000 });
  if (r.status !== 0) return null;
  try {
    const parsed = JSON.parse(r.stdout || "[]");
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return null;
  }
}

function listAvailableBackgrounds(epDir) {
  const list = [];
  const addFromDir = (relDir, group) => {
    const abs = path.join(epDir, relDir);
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs).sort()) {
      if (!/\.(png|jpg|jpeg|webp)$/i.test(f)) continue;
      if (relDir === "output" && f !== "thumbnail_bg.png") continue;
      const p = path.join(abs, f);
      list.push({
        src: `${relDir}/${f}`,
        label: `${group}: ${f}`,
        group,
        mtimeMs: Math.floor(fs.statSync(p).mtimeMs),
      });
    }
  };
  addFromDir("output", "Flow BG");
  addFromDir("assets/stills_8bit", "8-Bit");
  addFromDir("assets/stills", "3D Still");
  return list;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const cleanId = safeId(id);
  const epDir = path.join(EPISODES_DIR, cleanId);
  if (!fs.existsSync(epDir)) {
    return NextResponse.json({ error: "Episode tidak ditemukan" }, { status: 404 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("job") === "1") {
    return NextResponse.json(jobs.get(cleanId) || { status: "idle", logs: [] });
  }

  const thumbPath = path.join(epDir, "output", "thumbnail.jpg");
  const hasThumb = fs.existsSync(thumbPath);
  const title = url.searchParams.get("title") || "";
  const thumbText = url.searchParams.get("thumb") || "";

  return NextResponse.json({
    backgrounds: listAvailableBackgrounds(epDir),
    thumbnail: hasThumb ? "output/thumbnail.jpg" : null,
    mtimeMs: hasThumb ? Math.floor(fs.statSync(thumbPath).mtimeMs) : 0,
    lint: title ? lintTitleAndThumb(title, thumbText) : null,
    job: jobs.get(cleanId) || { status: "idle", logs: [] },
  });
}

export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const cleanId = safeId(id);
    const epDir = path.join(EPISODES_DIR, cleanId);
    if (!fs.existsSync(path.join(epDir, "episode.json"))) {
      return NextResponse.json({ error: "episode.json tidak ditemukan" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const action = body.action || "compose";

    // 1. Live yt-package pairing lint
    if (action === "lint") {
      const lint = lintTitleAndThumb(String(body.title || ""), String(body.thumbText || ""));
      return NextResponse.json({ lint });
    }

    // 2. Generate clean hero background via Google Flow (0 credits)
    if (action === "generate_bg") {
      const existing = jobs.get(cleanId);
      if (existing?.status === "running") {
        return NextResponse.json(existing);
      }
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const state = {
        status: "running",
        logs: ["🚀 Generating Thumbnail Background via Google Flow (0 credits)..."],
        startedAt: new Date().toISOString(),
      };
      jobs.set(cleanId, state);

      const scriptPath = path.join(PROJECT_ROOT, "scripts", "flow_generate_episode.mjs");
      const nodeArgs = [scriptPath, `episodes/${cleanId}`, "--mode", "thumbnail", "--force"];
      if (prompt) nodeArgs.push("--prompt", prompt);

      const child = spawn("node", nodeArgs, { cwd: PROJECT_ROOT, windowsHide: true });
      const pushLog = (chunk) => {
        const lines = String(chunk).split(/\r?\n/).filter(Boolean);
        state.logs.push(...lines);
        if (state.logs.length > 200) state.logs = state.logs.slice(-200);
      };
      child.stdout.on("data", pushLog);
      child.stderr.on("data", pushLog);
      child.on("error", (err) => {
        state.status = "error";
        state.logs.push(`❌ Failed to start Flow script: ${err.message}`);
      });
      child.on("close", (code) => {
        state.status = code === 0 ? "done" : "error";
        state.exitCode = code;
        state.finishedAt = new Date().toISOString();
        state.logs.push(code === 0 ? "✅ Thumbnail BG ready (output/thumbnail_bg.png)." : `❌ Flow exited with code ${code}`);
      });
      return NextResponse.json(state);
    }

    // 3. Compose 1280x720 output/thumbnail.jpg locally with Pillow
    const bgSrc = String(body.bgSrc || "").trim();
    if (!bgSrc) {
      return NextResponse.json({ error: "Pilih gambar background dulu (atau generate via Flow)." }, { status: 400 });
    }
    const absBg = path.resolve(epDir, bgSrc);
    if (!absBg.startsWith(path.resolve(epDir) + path.sep) || !fs.existsSync(absBg)) {
      return NextResponse.json({ error: `Background tidak ditemukan: ${bgSrc}` }, { status: 404 });
    }

    const thumbText = String(body.thumbText || "").trim();
    const badgeText = String(body.badgeText || "").trim();
    const style = ["bold_yellow", "red_alert", "cyan_tech", "8bit_hud"].includes(body.style)
      ? body.style
      : "bold_yellow";

    const pyBin = resolvePython();
    const scriptPath = path.join(PROJECT_ROOT, "scripts", "thumbnail_generate.py");
    const pyArgs = [scriptPath, `episodes/${cleanId}`, "--bg", bgSrc, "--style", style];
    if (thumbText) pyArgs.push("--text", thumbText);
    if (badgeText) pyArgs.push("--badge", badgeText);

    const r = spawnSync(pyBin, pyArgs, { cwd: PROJECT_ROOT, encoding: "utf8", windowsHide: true, timeout: 30000 });
    if (r.status !== 0) {
      return NextResponse.json(
        { error: (r.stderr || r.stdout || `thumbnail_generate.py failed (code ${r.status})`).slice(-500) },
        { status: 500 }
      );
    }

    const outPath = path.join(epDir, "output", "thumbnail.jpg");
    const mtimeMs = fs.existsSync(outPath) ? Math.floor(fs.statSync(outPath).mtimeMs) : Date.now();
    const lint = body.title ? lintTitleAndThumb(String(body.title), thumbText) : null;

    return NextResponse.json({
      success: true,
      thumbnail: "output/thumbnail.jpg",
      mtimeMs,
      log: (r.stdout || "").trim(),
      lint,
      backgrounds: listAvailableBackgrounds(epDir),
      episode: getEpisode(cleanId),
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
