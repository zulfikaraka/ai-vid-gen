import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EPISODES_DIR, getEpisode, PROJECT_ROOT, safeId } from "@/lib/store";

const jobs = globalThis.__renderJobs || (globalThis.__renderJobs = new Map());

export async function GET(_request, { params }) {
  const { id } = await params;
  const job = jobs.get(safeId(id)) || { status: "idle", logs: [] };
  return NextResponse.json(job);
}

function runCommandStep(cmd, args, cwd, onLog) {
  return new Promise((resolve, reject) => {
    onLog(`$ ${cmd} ${args.join(" ")}`);
    const useShell = cmd === "npx";
    const child = spawn(cmd, args, { cwd, shell: useShell, windowsHide: true });
    child.stdout.on("data", (d) => onLog(String(d)));
    child.stderr.on("data", (d) => onLog(String(d)));
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command failed (${code}): ${cmd} ${args.join(" ")}`));
    });
  });
}

export async function POST(request, { params }) {
  const { id } = await params;
  const cleanId = safeId(id);
  const body = await request.json().catch(() => ({}));
  const mode = body.mode || "all"; // "compile" | "all" | "long" | "shorts"

  const ep = getEpisode(cleanId);
  if (!ep) return NextResponse.json({ error: "Episode tidak ditemukan" }, { status: 404 });

  const existing = jobs.get(cleanId);
  if (existing?.status === "running") {
    return NextResponse.json(existing);
  }

  const state = {
    status: "running",
    mode,
    logs: [`Starting ${mode} pipeline for ${cleanId}...`],
    startedAt: new Date().toISOString(),
  };
  jobs.set(cleanId, state);

  const pushLog = (chunk) => {
    const lines = String(chunk).split(/\r?\n/).filter(Boolean);
    state.logs.push(...lines);
    if (state.logs.length > 300) state.logs = state.logs.slice(-300);
  };

  const isMotlab = ep.episode?.engine === "motlab_8bit";
  const workspaceRoot = path.resolve(PROJECT_ROOT, "..");
  const motlabCli = path.join(workspaceRoot, "motlab", "bin", "motlab.js");

  (async () => {
    try {
      const prefix = cleanId.split("_")[0] || cleanId;
      const outDir = path.join(EPISODES_DIR, cleanId, "output");
      fs.mkdirSync(outDir, { recursive: true });

      if (isMotlab) {
        await runCommandStep("node", ["scripts/build_motlab_episode.mjs", `episodes/${cleanId}`], PROJECT_ROOT, pushLog);

        const buildMotlabDir = path.join(EPISODES_DIR, cleanId, "build_motlab");
        const motlabOutDir = path.join(buildMotlabDir, "out");

        if (mode !== "compile") {
          const copyLatestMp4 = (targetName) => {
            if (!fs.existsSync(motlabOutDir)) return false;
            const mp4s = fs
              .readdirSync(motlabOutDir)
              .filter((f) => f.toLowerCase().endsWith(".mp4"))
              .map((f) => ({ f, mtime: fs.statSync(path.join(motlabOutDir, f)).mtimeMs }))
              .sort((a, b) => b.mtime - a.mtime);
            if (!mp4s.length) return false;
            fs.copyFileSync(path.join(motlabOutDir, mp4s[0].f), path.join(outDir, targetName));
            pushLog(`✅ Saved -> output/${targetName}`);
            return true;
          };

          if (mode === "all" || mode === "long") {
            await runCommandStep(
              "node",
              [motlabCli, "render", path.join(buildMotlabDir, "project.json"), "--scale", "1"],
              PROJECT_ROOT,
              pushLog
            );
            copyLatestMp4(`${prefix}_long_16x9.mp4`);
          }
          if (mode === "all" || mode === "shorts") {
            for (const mod of ep.episode.modules || []) {
              const projFile = path.join(buildMotlabDir, `project-short-${mod.id}.json`);
              if (!fs.existsSync(projFile)) continue;
              await runCommandStep(
                "node",
                [motlabCli, "render", projFile, "--scale", "1"],
                PROJECT_ROOT,
                pushLog
              );
              copyLatestMp4(`${prefix}_short_${mod.id}_9x16.mp4`);
            }
          }
        }
      } else {
        // HyperFrames 3D pipeline
        const buildAssets = path.join(EPISODES_DIR, cleanId, "build", "assets");
        if (fs.existsSync(buildAssets)) {
          fs.rmSync(buildAssets, { recursive: true, force: true });
        }

        await runCommandStep("node", ["engine/compiler/build_episode.mjs", `episodes/${cleanId}`], PROJECT_ROOT, pushLog);

        if (mode !== "compile") {
          if (mode === "all" || mode === "long") {
            await runCommandStep(
              "npx",
              [
                "hyperframes",
                "render",
                "--composition",
                `episodes/${cleanId}/build/long_16x9.html`,
                "--output",
                `episodes/${cleanId}/output/${prefix}_long_16x9.mp4`,
              ],
              PROJECT_ROOT,
              pushLog
            );
          }
          if (mode === "all" || mode === "shorts") {
            for (const mod of ep.episode.modules || []) {
              await runCommandStep(
                "npx",
                [
                  "hyperframes",
                  "render",
                  "--composition",
                  `episodes/${cleanId}/build/short_${mod.id}_9x16.html`,
                  "--output",
                  `episodes/${cleanId}/output/${prefix}_short_${mod.id}_9x16.mp4`,
                ],
                PROJECT_ROOT,
                pushLog
              );
            }
          }
        }
      }

      state.status = "done";
      state.finishedAt = new Date().toISOString();
      pushLog("✅ Compile & render completed!");
    } catch (err) {
      state.status = "error";
      state.error = err.message;
      state.finishedAt = new Date().toISOString();
      pushLog(`❌ ${err.message}`);
    }
  })();

  return NextResponse.json(state);
}
