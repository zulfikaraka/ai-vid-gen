import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EPISODES_DIR, PROJECT_ROOT, safeId } from "@/lib/store";

export async function POST(_request, { params }) {
  const { id } = await params;
  const cleanId = safeId(id);
  const epDir = path.join(EPISODES_DIR, cleanId);
  if (!fs.existsSync(path.join(epDir, "episode.json"))) {
    return NextResponse.json({ error: "episode.json tidak ditemukan" }, { status: 404 });
  }

  const scriptPath = path.join(PROJECT_ROOT, "scripts", "sfx_generate.mjs");
  const r = spawnSync("node", [scriptPath, `episodes/${cleanId}`], {
    cwd: PROJECT_ROOT,
    encoding: "utf8",
    timeout: 60000,
    windowsHide: true,
  });

  const logs = `${r.stdout || ""}\n${r.stderr || ""}`.split(/\r?\n/).filter(Boolean);
  if (r.status !== 0) {
    return NextResponse.json({ error: logs.join("\n") || "Gagal generate SFX", logs }, { status: 500 });
  }
  return NextResponse.json({ ok: true, logs });
}
