import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EPISODES_DIR, PROJECT_ROOT, safeId } from "@/lib/store";

const jobs = globalThis.__visualJobs || (globalThis.__visualJobs = new Map());

function resolveBlender() {
  const candidates = [
    process.env.BLENDER_BIN,
    "D:\\Werk\\Blender\\blender.exe",
    "C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "blender";
}

function findRunningJob() {
  for (const [epId, job] of jobs.entries()) {
    if (job?.status === "running") return { epId, job };
  }
  return null;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const cleanId = safeId(id);
  const url = new URL(request.url);

  if (url.searchParams.get("checkFlow") === "1") {
    const running = findRunningJob();
    if (running) {
      return NextResponse.json({
        signedIn: true,
        inProject: true,
        busy: true,
        hint: `Flow sedang sibuk menjalankan job untuk ${running.epId}.`,
      });
    }
    const scriptPath = path.join(PROJECT_ROOT, "scripts", "flow_generate_episode.mjs");
    const r = spawnSync("node", [scriptPath, "--mode", "status"], {
      cwd: PROJECT_ROOT,
      encoding: "utf8",
      timeout: 35000,
      windowsHide: true,
    });
    const out = `${r.stdout || ""}\n${r.stderr || ""}`;
    const line = out
      .split(/\r?\n/)
      .find((l) => l.startsWith("FLOW_STATUS_JSON:"));
    if (line) {
      try {
        const parsed = JSON.parse(line.replace("FLOW_STATUS_JSON:", ""));
        globalThis.__flowCreditsCache = {
          synced: true,
          signedIn: Boolean(parsed.signedIn),
          inProject: Boolean(parsed.inProject),
          plan: parsed.plan || null,
          credits: parsed.credits ?? null,
          hint: parsed.hint || parsed.error || null,
          updatedAt: new Date().toISOString(),
        };
        return NextResponse.json(parsed);
      } catch {
        // fall through
      }
    }
    return NextResponse.json({
      signedIn: false,
      inProject: false,
      error: (r.stderr || r.stdout || "Gagal mengecek status Flow").slice(-400),
    });
  }

  const job = jobs.get(cleanId) || { status: "idle", logs: [] };
  return NextResponse.json(job);
}

export async function POST(request, { params }) {
  const { id } = await params;
  const cleanId = safeId(id);
  const epDir = path.join(EPISODES_DIR, cleanId);
  if (!fs.existsSync(path.join(epDir, "episode.json"))) {
    return NextResponse.json({ error: "episode.json tidak ditemukan" }, { status: 404 });
  }

  const running = findRunningJob();
  if (running) {
    if (running.epId === cleanId) {
      return NextResponse.json(running.job);
    }
    return NextResponse.json(
      { error: `Chrome Flow sedang digunakan oleh episode "${running.epId}". Tunggu hingga selesai.` },
      { status: 409 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const mode = ["clips", "stills_8bit", "stills"].includes(body.mode) ? body.mode : "stills";
  // Mode 8-bit ALWAYS uses Blender automatically; Mode 3D supports choosing "flow" or "blender"
  const provider = mode === "stills_8bit" ? "blender" : body.provider === "blender" ? "blender" : "flow";
  const fileName = typeof body.fileName === "string" && body.fileName.trim() ? path.basename(body.fileName.trim()) : "";
  const force = Boolean(body.force);
  const maxCredits = provider === "flow" && mode === "clips" ? Math.max(0, Math.min(100, Number(body.maxCredits ?? 25) || 25)) : 0;
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : "";

  const label =
    provider === "blender"
      ? fileName
        ? `Blender ${mode === "stills_8bit" ? "8-Bit" : mode === "clips" ? "3D Clip" : "3D Still"} (${fileName}) · 0 cr`
        : `Blender Missing ${mode === "stills_8bit" ? "8-Bit Assets" : mode === "clips" ? "3D Clips" : "3D Stills"} (0 cr)`
      : fileName
      ? `${mode === "clips" ? "Veo Clip" : "3D Still"} (${fileName})`
      : mode === "clips"
      ? `Missing Veo Clips (max ${maxCredits} cr/clip)`
      : "Missing 3D Stills (0 credits)";

  const state = {
    status: "running",
    mode,
    provider,
    fileName: fileName || null,
    logs: [`🚀 Starting ${provider === "blender" ? "Blender 5.2 GPU" : "Google Flow"} generation: ${label}...`],
    startedAt: new Date().toISOString(),
  };
  jobs.set(cleanId, state);

  let cmd = "node";
  let cmdArgs = [];
  if (provider === "blender") {
    cmd = resolveBlender();
    const blenderScript = path.join(PROJECT_ROOT, "scripts", "blender_generate_episode.py");
    const blenderMode = mode === "stills_8bit" ? "stills_8bit" : mode === "clips" ? "clips_3d" : "stills_3d";
    cmdArgs = ["-b", "-P", blenderScript, "--", `episodes/${cleanId}`, "--mode", blenderMode];
    if (fileName) cmdArgs.push("--file", fileName);
    if (force) cmdArgs.push("--force");
    state.logs.push(`Using Blender: ${cmd}`);
  } else {
    const scriptPath = path.join(PROJECT_ROOT, "scripts", "flow_generate_episode.mjs");
    cmdArgs = [scriptPath, `episodes/${cleanId}`, "--mode", mode];
    if (fileName) cmdArgs.push("--file", fileName);
    if (force) cmdArgs.push("--force");
    if (mode === "clips") {
      cmdArgs.push("--max-credits", String(maxCredits));
      if (model) cmdArgs.push("--model", model);
    }
  }

  const child = spawn(cmd, cmdArgs, {
    cwd: PROJECT_ROOT,
    windowsHide: true,
  });

  const pushLog = (chunk) => {
    const lines = String(chunk).split(/\r?\n/).filter(Boolean);
    state.logs.push(...lines);
    if (state.logs.length > 300) state.logs = state.logs.slice(-300);
  };

  child.stdout.on("data", pushLog);
  child.stderr.on("data", pushLog);
  child.on("error", (err) => {
    state.status = "error";
    state.finishedAt = new Date().toISOString();
    state.logs.push(`❌ Failed to start ${provider === "blender" ? "Blender" : "Flow"} (${cmd}): ${err.message}`);
  });
  child.on("close", (code) => {
    state.status = code === 0 ? "done" : "error";
    state.exitCode = code;
    state.finishedAt = new Date().toISOString();
    state.logs.push(
      code === 0
        ? `✅ ${provider === "blender" ? "Blender" : "Flow"} visual generation finished.`
        : `❌ ${provider === "blender" ? "Blender" : "Flow"} visual generation exited with code ${code}`
    );
  });

  return NextResponse.json(state);
}
