import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EPISODES_DIR, safeId } from "@/lib/store";

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const cleanId = safeId(id);
    const wordsPath = path.join(EPISODES_DIR, cleanId, "audio", "words.json");
    if (!fs.existsSync(wordsPath)) {
      return NextResponse.json({ words: [], exists: false });
    }
    const raw = JSON.parse(fs.readFileSync(wordsPath, "utf8"));
    const words = Array.isArray(raw) ? raw : [];
    return NextResponse.json({ words, exists: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const cleanId = safeId(id);
    const audioDir = path.join(EPISODES_DIR, cleanId, "audio");
    if (!fs.existsSync(path.join(EPISODES_DIR, cleanId, "episode.json"))) {
      return NextResponse.json({ error: "Episode tidak ditemukan" }, { status: 404 });
    }
    const body = await request.json();
    if (!Array.isArray(body.words)) {
      return NextResponse.json({ error: "Payload words harus berupa array" }, { status: 400 });
    }

    const cleaned = body.words
      .map((w) => ({
        word: String(w.word ?? w.w ?? "").trim(),
        start: Number(w.start ?? w.s ?? 0),
        end: Number(w.end ?? w.e ?? 0),
      }))
      .filter((w) => w.word.length > 0);

    fs.mkdirSync(audioDir, { recursive: true });
    const wordsPath = path.join(audioDir, "words.json");
    fs.writeFileSync(wordsPath, JSON.stringify(cleaned, null, 2) + "\n", "utf8");
    return NextResponse.json({ success: true, count: cleaned.length, words: cleaned });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
