"use client";

import { useState, useEffect } from "react";
import {
  Sparkles,
  RefreshCw,
  FileText,
  Mic,
  Image as ImageIcon,
  PlayCircle,
  CheckCircle2,
  Copy,
  Upload,
  Plus,
  ArrowRight,
  Save,
  Trash2,
} from "lucide-react";
import ImageLightbox from "./ImageLightbox";

const PILLARS = [
  { id: "tech", label: "Tech & Gadget Myths" },
  { id: "health", label: "Body, Food & Health Myths" },
  { id: "physics", label: "Everyday Physics & Objects" },
  { id: "history", label: "History & Viral Claims" },
];

const STEPS = [
  { id: "topic", label: "1. Topic & Title", icon: Sparkles },
  { id: "script", label: "2. Script & Metadata", icon: FileText },
  { id: "audio", label: "3. Audio (VO)", icon: Mic },
  { id: "visuals", label: "4. Visual Assets", icon: ImageIcon },
  { id: "render", label: "5. Compile & Render", icon: PlayCircle },
];

const PIXEL_PRESETS = [
  {
    id: "engineering_hud",
    title: "Engineering",
    subtitle: "8-Bit Engineering HUD (@engineeredwithin1)",
    desc: "2.5D pixel mechanics, blueprint grid, telemetry HUD & hazard callouts.",
    swatches: ["#091224", "#38bdf8", "#fbbf24", "#e63946"],
    accent: "#38bdf8",
    bgColor: "#091224",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.72, pointerEvents: "none" }}
      >
        <rect width="320" height="140" fill="#091224" />
        {/* Blueprint pixel grid */}
        <g stroke="#12213d" strokeWidth="1">
          {[20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300].map((x) => (
            <line key={`x${x}`} x1={x} y1="0" x2={x} y2="140" />
          ))}
          {[20, 40, 60, 80, 100, 120].map((y) => (
            <line key={`y${y}`} x1="0" y1={y} x2="320" y2={y} />
          ))}
        </g>
        {/* Pixel mechanical cutaway gear & piston on right side */}
        <g transform="translate(184, 18)">
          {/* Casing block */}
          <rect x="8" y="16" width="108" height="84" fill="#1e293b" />
          <rect x="12" y="20" width="100" height="76" fill="#0f172a" />
          {/* Pixel Gear */}
          <rect x="46" y="34" width="28" height="28" fill="#64748b" />
          <rect x="54" y="26" width="12" height="8" fill="#cbd5e1" />
          <rect x="54" y="62" width="12" height="8" fill="#cbd5e1" />
          <rect x="38" y="42" width="8" height="12" fill="#cbd5e1" />
          <rect x="74" y="42" width="8" height="12" fill="#cbd5e1" />
          <rect x="54" y="42" width="12" height="12" fill="#091224" />
          <rect x="58" y="46" width="4" height="4" fill="#fbbf24" />
          {/* Pixel Piston / Energy Flow */}
          <rect x="18" y="74" width="32" height="10" fill="#38bdf8" />
          <rect x="54" y="74" width="22" height="10" fill="#fbbf24" />
          <rect x="80" y="74" width="24" height="10" fill="#e63946" />
          {/* Telemetry HUD bars */}
          <rect x="88" y="28" width="18" height="4" fill="#38bdf8" />
          <rect x="88" y="36" width="14" height="4" fill="#22c55e" />
          <rect x="88" y="44" width="10" height="4" fill="#fbbf24" />
          {/* Hazard stripes */}
          <rect x="12" y="12" width="16" height="4" fill="#fbbf24" />
          <rect x="32" y="12" width="16" height="4" fill="#e63946" />
          <rect x="52" y="12" width="16" height="4" fill="#fbbf24" />
        </g>
        {/* Subtle left HUD bracket */}
        <rect x="10" y="10" width="4" height="20" fill="#38bdf8" opacity="0.7" />
        <rect x="10" y="10" width="20" height="4" fill="#38bdf8" opacity="0.7" />
      </svg>
    ),
  },
  {
    id: "biology_cutaway",
    title: "Biological",
    subtitle: "8-Bit Biology Cutaway (@8bit_sciences)",
    desc: "2D pixel cross-section, organic tissue layers, time-lapse badge & minimal callouts.",
    swatches: ["#120c1c", "#d99b78", "#b85d68", "#e0f2fe"],
    accent: "#f472b6",
    bgColor: "#120c1c",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.78, pointerEvents: "none" }}
      >
        <rect width="320" height="140" fill="#120c1c" />
        {/* Layered organic cutaway on right */}
        <g transform="translate(174, 16)">
          {/* Epidermis layer */}
          <rect x="6" y="16" width="124" height="18" fill="#d99b78" />
          <rect x="6" y="12" width="30" height="4" fill="#e6b08f" />
          <rect x="50" y="12" width="42" height="4" fill="#e6b08f" />
          {/* Dermis layer */}
          <rect x="6" y="34" width="124" height="32" fill="#b85d68" />
          {/* Muscle / deep tissue layer */}
          <rect x="6" y="66" width="124" height="36" fill="#9e2a3b" />
          {/* Blood vessel channel */}
          <rect x="18" y="48" width="96" height="10" fill="#6b1022" />
          <rect x="26" y="50" width="10" height="6" fill="#e63946" />
          <rect x="48" y="50" width="10" height="6" fill="#e63946" />
          <rect x="74" y="50" width="10" height="6" fill="#e63946" />
          <rect x="96" y="50" width="10" height="6" fill="#e63946" />
          {/* Pixel cells / immune spheres */}
          <rect x="34" y="74" width="14" height="14" fill="#e0f2fe" />
          <rect x="38" y="78" width="6" height="6" fill="#38bdf8" />
          <rect x="76" y="72" width="16" height="16" fill="#e0f2fe" />
          <rect x="80" y="76" width="8" height="8" fill="#22c55e" />
          {/* Minimal callout pointer */}
          <rect x="92" y="24" width="2" height="24" fill="#f4efe2" />
          <rect x="92" y="24" width="24" height="2" fill="#f4efe2" />
        </g>
        {/* Subtle time-lapse pill accent */}
        <rect x="10" y="10" width="4" height="20" fill="#f472b6" opacity="0.7" />
        <rect x="10" y="10" width="20" height="4" fill="#f472b6" opacity="0.7" />
      </svg>
    ),
  },
  {
    id: "glow_sketch",
    title: "Glow Sketch",
    subtitle: "Neon Wireframe Sketch (0 cr)",
    desc: "Latar hitam pekat dengan garis sketsa neon emas/cyan menyala & sorotan lampu kerucut.",
    swatches: ["#050508", "#fbbf24", "#f59e0b", "#38bdf8"],
    accent: "#fbbf24",
    bgColor: "#050508",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.85, pointerEvents: "none" }}
      >
        <defs>
          <radialGradient id="glowSpot" cx="76%" cy="20%" r="70%">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#050508" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="140" fill="#050508" />
        <rect width="320" height="140" fill="url(#glowSpot)" />
        {/* Overhead cone + glowing wireframe */}
        <polygon points="236,4 176,126 296,126" fill="#fbbf24" opacity="0.09" />
        <ellipse cx="236" cy="112" rx="46" ry="12" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="4 4" />
        <line x1="212" y1="30" x2="212" y2="112" stroke="#fde68a" strokeWidth="2.5" />
        <line x1="212" y1="34" x2="274" y2="34" stroke="#fbbf24" strokeWidth="2.5" />
        <path d="M214 38 Q232 30 250 42 T274 40 L274 72 Q252 76 232 68 T214 72 Z" fill="none" stroke="#fbbf24" strokeWidth="2" />
        <circle cx="284" cy="24" r="2.5" fill="#38bdf8" />
        <circle cx="192" cy="48" r="2" fill="#fde68a" />
      </svg>
    ),
  },
  {
    id: "chalkboard",
    title: "ChalkBoard Style",
    subtitle: "Hand-Drawn Chalk Education (0 cr)",
    desc: "Papan tulis hijau bertekstur dengan gambar kapur putih-hijau & catatan diagram rumus.",
    swatches: ["#142b20", "#f8fafc", "#a7f3d0", "#6b4423"],
    accent: "#a7f3d0",
    bgColor: "#142b20",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.85, pointerEvents: "none" }}
      >
        <rect width="320" height="140" fill="#142b20" />
        <rect x="4" y="4" width="312" height="132" fill="none" stroke="#6b4423" strokeWidth="8" />
        {/* Chalk diagrams on right */}
        <g stroke="#e2f7ec" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="3 1.5">
          <line x1="204" y1="28" x2="204" y2="108" />
          <line x1="204" y1="32" x2="268" y2="32" />
          <path d="M206 36 Q228 28 248 40 T268 38 L268 68 Q246 72 226 64 T206 68" />
          <path d="M180 108 Q235 96 294 112" />
        </g>
        <text x="194" y="24" fill="#a7f3d0" fontSize="10" fontFamily="monospace">F = m·a</text>
        {/* Chalk tray pieces */}
        <rect x="210" y="128" width="18" height="4" fill="#f8fafc" />
        <rect x="234" y="128" width="14" height="4" fill="#fde047" />
        <rect x="254" y="128" width="14" height="4" fill="#fca5a5" />
      </svg>
    ),
  },
  {
    id: "flat_vector",
    title: "Flat Vector",
    subtitle: "Modern Flat Motion Graphics (0 cr)",
    desc: "Vektor geometris bersih tanpa outline (ala Kurzgesagt), palet indigo malam & gerak mulus.",
    swatches: ["#0f1738", "#6366f1", "#f97316", "#38bdf8"],
    accent: "#818cf8",
    bgColor: "#0f1738",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.88, pointerEvents: "none" }}
      >
        <rect width="320" height="140" fill="#0f1738" />
        <polygon points="220,0 290,0 260,140 175,140" fill="#6366f1" opacity="0.18" />
        <circle cx="272" cy="34" r="18" fill="#38bdf8" />
        <circle cx="266" cy="30" r="6" fill="#22c55e" />
        <path d="M160 112 Q220 82 320 108 L320 140 L160 140 Z" fill="#1e293b" />
        <rect x="218" y="42" width="5" height="62" rx="2" fill="#f8fafc" />
        <rect x="223" y="44" width="48" height="28" rx="4" fill="#f97316" />
        <rect x="223" y="44" width="18" height="14" rx="2" fill="#38bdf8" />
      </svg>
    ),
  },
  {
    id: "minimal_line",
    title: "Minimal Line",
    subtitle: "Monochrome Wireframe & Grid (0 cr)",
    desc: "Latar hitam murni, garis tipis putih/perak, grid perspektif & 1 objek solid bercahaya.",
    swatches: ["#000000", "#ffffff", "#94a3b8", "#334155"],
    accent: "#e2e8f0",
    bgColor: "#000000",
    renderArtwork: () => (
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.9, pointerEvents: "none" }}
      >
        <rect width="320" height="140" fill="#000000" />
        {/* Perspective floor grid */}
        <g stroke="#334155" strokeWidth="1">
          <line x1="160" y1="106" x2="310" y2="106" />
          <line x1="145" y1="120" x2="318" y2="120" />
          <line x1="210" y1="96" x2="180" y2="136" />
          <line x1="245" y1="96" x2="245" y2="136" />
          <line x1="280" y1="96" x2="306" y2="136" />
        </g>
        {/* Minimalist wireframe + glowing white focal object */}
        <line x1="216" y1="30" x2="216" y2="112" stroke="#ffffff" strokeWidth="1.5" />
        <line x1="216" y1="32" x2="270" y2="32" stroke="#ffffff" strokeWidth="1.5" />
        <rect x="220" y="36" width="46" height="28" fill="#ffffff" />
        <circle cx="282" cy="28" r="9" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
      </svg>
    ),
  },
];

export default function CreateVideoView({ episodes, onRefresh, onToast, onGoVideos }) {
  const [selectedEpId, setSelectedEpId] = useState(episodes[0]?.id || "");
  const [step, setStep] = useState("topic");

  // Step 1: Topic generator
  const [pillar, setPillar] = useState("tech");
  const [engineMode, setEngineMode] = useState("hyperframes_3d"); // "hyperframes_3d" | "motlab_8bit_eng" | "motlab_8bit_bio"
  const [customHint, setCustomHint] = useState("");
  const [ideas, setIdeas] = useState([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState(null);

  // Step 2: Script editor
  const [generatingScript, setGeneratingScript] = useState(false);
  const [scriptJsonText, setScriptJsonText] = useState("");
  const [savingScript, setSavingScript] = useState(false);

  // Step 3: TTS + Auto-SFX + VO/Subtitle Editor
  const [ttsJob, setTtsJob] = useState({ status: "idle", logs: [] });
  const [generatingSfx, setGeneratingSfx] = useState(false);
  const [ttsTier, setTtsTier] = useState("local"); // "local" (OmniVoice GPU) | "free" (Gemini TTS) | "paid" (ElevenLabs)
  const [ttsModel, setTtsModel] = useState("eleven_multilingual_v2");
  const [ttsVoice, setTtsVoice] = useState("CwhRBWXzGAHq8TQ4Fs17"); // Roger (Premade)
  const [ttsForce, setTtsForce] = useState(false);
  const [audioEditorTab, setAudioEditorTab] = useState("narration"); // "narration" | "subtitle"
  const [narrationDrafts, setNarrationDrafts] = useState([]);
  const [savingNarrations, setSavingNarrations] = useState(false);
  const [subtitleWords, setSubtitleWords] = useState([]);
  const [savingSubtitles, setSavingSubtitles] = useState(false);
  const [subFind, setSubFind] = useState("");
  const [subReplace, setSubReplace] = useState("");

  // Step 4: Visuals (Google Flow or Blender 5.2 GPU)
  const [visualJob, setVisualJob] = useState({ status: "idle", logs: [] });
  const [visualProvider3D, setVisualProvider3D] = useState("flow"); // "flow" | "blender"
  const [lightboxImg, setLightboxImg] = useState(null);
  const [flowStatus, setFlowStatus] = useState(null);
  const [checkingFlow, setCheckingFlow] = useState(false);
  const [clipMaxCredits, setClipMaxCredits] = useState(25);

  // Step 5: Render job
  const [renderJob, setRenderJob] = useState({ status: "idle", logs: [] });

  const currentEp = episodes.find((e) => e.id === selectedEpId) || null;

  useEffect(() => {
    if (!selectedEpId && episodes.length > 0) {
      setSelectedEpId(episodes[0].id);
    }
  }, [episodes, selectedEpId]);

  useEffect(() => {
    if (currentEp?.episode) {
      setScriptJsonText(JSON.stringify(currentEp.episode, null, 2));
    }
  }, [currentEp?.id, currentEp?.episode?.title, currentEp?.episode?.modules?.length]);

  // Poll TTS job while running
  useEffect(() => {
    if (!selectedEpId || ttsJob.status !== "running") return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/episodes/${selectedEpId}/tts`);
      const data = await res.json();
      setTtsJob(data);
      if (data.status !== "running") {
        clearInterval(t);
        onRefresh();
      }
    }, 2500);
    return () => clearInterval(t);
  }, [selectedEpId, ttsJob.status, onRefresh]);

  // Poll Visuals (Flow) job while running
  useEffect(() => {
    if (!selectedEpId || visualJob.status !== "running") return;
    let lastSavedCount = (visualJob.logs || []).filter((l) => l.includes("Tersimpan ->")).length;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/episodes/${selectedEpId}/visuals`);
        const data = await res.json();
        setVisualJob(data);
        const savedCount = (data.logs || []).filter((l) => l.includes("Tersimpan ->")).length;
        if (savedCount > lastSavedCount) {
          lastSavedCount = savedCount;
          onRefresh();
        }
        if (data.status !== "running") {
          clearInterval(t);
          onRefresh();
          if (data.status === "done") onToast("✅ Auto-generate visual via Google Flow selesai!");
        }
      } catch {
        // ignore transient poll error
      }
    }, 3000);
    return () => clearInterval(t);
  }, [selectedEpId, visualJob.status, onRefresh, onToast]);

  // Poll Render job while running
  useEffect(() => {
    if (!selectedEpId || renderJob.status !== "running") return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/episodes/${selectedEpId}/render`);
      const data = await res.json();
      setRenderJob(data);
      if (data.status !== "running") {
        clearInterval(t);
        onRefresh();
        if (data.status === "done") onToast("🎉 Compile & render selesai! Cek menu Videos/Shorts.");
      }
    }, 3000);
    return () => clearInterval(t);
  }, [selectedEpId, renderJob.status, onRefresh, onToast]);

  async function handleGenerateIdeas() {
    setLoadingIdeas(true);
    try {
      const prevTitles = [
        ...episodes.map((e) => e.episode.title),
        ...ideas.map((i) => i.title),
      ].filter(Boolean);
      const res = await fetch("/api/ai/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pillar, customHint, previousTitles: prevTitles }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal generate ide topik");
      setIdeas(data.ideas || []);
      onToast(`✨ 5 ide judul dibuat via ${data.provider}`);
    } catch (err) {
      onToast(`❌ ${err.message}`);
    } finally {
      setLoadingIdeas(false);
    }
  }

  async function handleSelectIdeaAndCreate(idea) {
    try {
      const isMotlab = engineMode.startsWith("motlab_8bit");
      const pixelPreset = engineMode === "motlab_8bit_bio" ? "biology_cutaway" : "engineering_hud";
      const res = await fetch("/api/episodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: idea.slug,
          title: idea.title,
          pillar,
          angle: idea.angle,
          engine: isMotlab ? "motlab_8bit" : "hyperframes_3d",
          pixelPreset,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat episode");
      setSelectedIdea(idea);
      await onRefresh();
      setSelectedEpId(data.episode.id);
      setStep("script");
      onToast(`✅ Episode "${data.episode.id}" dibuat! Lanjut generate Script & Metadata.`);
    } catch (err) {
      onToast(`❌ ${err.message}`);
    }
  }

  async function handleGenerateScript() {
    if (!currentEp) return;
    setGeneratingScript(true);
    try {
      const res = await fetch("/api/ai/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: currentEp.id,
          title: currentEp.episode.title,
          angle: currentEp.episode.angle || selectedIdea?.angle || "",
          myths: selectedIdea?.myths || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal generate script");
      setScriptJsonText(JSON.stringify(data.episode.episode, null, 2));
      await onRefresh();
      onToast(`✨ Script + Metadata Long & Shorts dibuat via ${data.provider}`);
    } catch (err) {
      onToast(`❌ ${err.message}`);
    } finally {
      setGeneratingScript(false);
    }
  }

  async function handleSaveScript() {
    if (!currentEp) return;
    setSavingScript(true);
    try {
      const parsed = JSON.parse(scriptJsonText);
      const res = await fetch(`/api/episodes/${currentEp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episode: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan episode.json");
      await onRefresh();
      onToast("✅ episode.json berhasil disimpan.");
    } catch (err) {
      onToast(`❌ JSON tidak valid / gagal simpan: ${err.message}`);
    } finally {
      setSavingScript(false);
    }
  }

  async function handleGenerateSfx() {
    if (!currentEp) return;
    setGeneratingSfx(true);
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}/sfx`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal generate Auto-SFX");
      onToast("✅ Auto-SFX (Long + Shorts) berhasil dibuat (0 kredit)!");
      await onRefresh();
    } catch (err) {
      onToast(`❌ ${err.message}`);
    } finally {
      setGeneratingSfx(false);
    }
  }

  async function handleUpdateEpisodeEngine(nextEngine, nextPreset) {
    if (!currentEp) return;
    try {
      const updated = {
        ...currentEp.episode,
        engine: nextEngine,
        ...(nextPreset ? { pixelPreset: nextPreset } : {}),
      };
      const res = await fetch(`/api/episodes/${currentEp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episode: updated }),
      });
      if (!res.ok) throw new Error("Gagal mengubah engine episode");
      onToast(`✅ Engine episode diubah ke ${nextEngine === "motlab_8bit" ? "8-Bit (motlab)" : "3D (HyperFrames + Flow)"}`);
      await onRefresh();
    } catch (err) {
      onToast(`❌ ${err.message}`);
    }
  }

  async function handleDeleteEpisode() {
    if (!currentEp) return;
    const isUploaded =
      currentEp.deliverables?.long?.status === "uploaded" ||
      (currentEp.deliverables?.shorts || []).some((s) => s.status === "uploaded");
    const warn = isUploaded
      ? "\n\n⚠️ Episode ini sudah pernah di-upload ke YouTube. Hapus di sini hanya memindahkan file lokal ke episodes/_trash/ (tidak menghapus video di YouTube)."
      : "\n\nFolder episode akan dipindahkan ke episodes/_trash/ (aman, masih bisa di-restore manual).";
    if (!window.confirm(`Hapus episode "${currentEp.id}"?${warn}`)) return;
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}?mode=trash`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus episode");
      onToast(`🗑️ Episode ${currentEp.id} dipindahkan ke ${data.trashPath}`);
      setSelectedEpId("");
      await onRefresh();
    } catch (err) {
      onToast(`❌ ${err.message}`);
    }
  }

  useEffect(() => {
    if (!currentEp) {
      setNarrationDrafts([]);
      setSubtitleWords([]);
      return;
    }
    const ep = currentEp.episode || {};
    const rows = [];
    (ep.intro?.beats || []).forEach((b, i) =>
      rows.push({ section: "intro", modIdx: -1, beatIdx: i, label: `Intro · Beat ${i + 1}`, duration: b.duration, text: b.narration || "" })
    );
    (ep.modules || []).forEach((m, mi) =>
      (m.beats || []).forEach((b, i) =>
        rows.push({ section: "module", modIdx: mi, beatIdx: i, label: `${m.title || m.id} · Beat ${i + 1}`, duration: b.duration, text: b.narration || "" })
      )
    );
    (ep.outro?.beats || []).forEach((b, i) =>
      rows.push({ section: "outro", modIdx: -1, beatIdx: i, label: `Outro · Beat ${i + 1}`, duration: b.duration, text: b.narration || "" })
    );
    setNarrationDrafts(rows);

    fetch(`/api/episodes/${currentEp.id}/words`)
      .then((r) => (r.ok ? r.json() : { words: [] }))
      .then((d) => setSubtitleWords(Array.isArray(d.words) ? d.words : []))
      .catch(() => setSubtitleWords([]));
  }, [currentEp?.id, currentEp?.audioFiles?.length, ttsJob.status]);

  async function handleSaveNarrations() {
    if (!currentEp) return;
    setSavingNarrations(true);
    try {
      const updated = JSON.parse(JSON.stringify(currentEp.episode));
      for (const row of narrationDrafts) {
        if (row.section === "intro" && updated.intro?.beats?.[row.beatIdx]) {
          updated.intro.beats[row.beatIdx].narration = row.text;
        } else if (row.section === "module" && updated.modules?.[row.modIdx]?.beats?.[row.beatIdx]) {
          updated.modules[row.modIdx].beats[row.beatIdx].narration = row.text;
        } else if (row.section === "outro" && updated.outro?.beats?.[row.beatIdx]) {
          updated.outro.beats[row.beatIdx].narration = row.text;
        }
      }
      const res = await fetch(`/api/episodes/${currentEp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episode: updated }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan naskah VO");
      setTtsForce(true);
      onToast("✅ Naskah VO disimpan! Centang Force aktif — klik Generate VO untuk rekam ulang suara.");
      await onRefresh();
    } catch (err) {
      onToast(`❌ ${err.message}`);
    } finally {
      setSavingNarrations(false);
    }
  }

  function handleFindReplaceSubtitles() {
    const find = subFind.trim();
    if (!find) return;
    let changed = 0;
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const next = subtitleWords.map((w) => {
      if (re.test(w.word)) {
        changed++;
        return { ...w, word: w.word.replace(re, subReplace) };
      }
      return w;
    });
    setSubtitleWords(next);
    onToast(changed > 0 ? `✏️ ${changed} kata diganti (klik Simpan Subtitle untuk menyimpan)` : `Tidak ditemukan "${find}"`);
  }

  async function handleSaveSubtitles() {
    if (!currentEp) return;
    setSavingSubtitles(true);
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}/words`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: subtitleWords }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan subtitle");
      setSubtitleWords(data.words || []);
      onToast(`✅ Subtitle (${data.count} kata) disimpan ke audio/words.json! Re-compile di Tab 5 untuk update video.`);
    } catch (err) {
      onToast(`❌ ${err.message}`);
    } finally {
      setSavingSubtitles(false);
    }
  }

  async function handleRunTts() {
    if (!currentEp) return;
    const res = await fetch(`/api/episodes/${currentEp.id}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tier: ttsTier,
        model: ttsTier === "paid" ? ttsModel : undefined,
        voice: ttsTier === "paid" ? ttsVoice : undefined,
        force: ttsForce,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(`❌ ${data.error}`);
      return;
    }
    setTtsJob(data);
    onToast(
      ttsTier === "local"
        ? "🎙 Proses generate VO (Local GPU — OmniVoice Clone · 0 cr) dimulai..."
        : ttsTier === "paid"
        ? `🎙 Proses generate VO (Paid — ElevenLabs ${ttsModel}) dimulai...`
        : "🎙 Proses generate VO (Free — Gemini TTS) dimulai..."
    );
  }

  async function handleCheckFlowStatus() {
    if (!currentEp) return;
    setCheckingFlow(true);
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}/visuals?checkFlow=1`);
      const data = await res.json();
      setFlowStatus(data);
      if (data.signedIn && data.inProject) {
        onToast(`✅ Flow siap (${data.plan || "active"} | kredit: ${data.credits ?? "?"})`);
      } else {
        onToast(`⚠️ ${data.hint || data.error || "Belum login ke Google Flow di Chrome Flow."}`);
      }
    } catch (err) {
      onToast(`❌ Gagal cek Flow: ${err.message}`);
    } finally {
      setCheckingFlow(false);
    }
  }

  async function handleRunFlowVisuals({ mode, fileName = "", force = false, provider = "" }) {
    if (!currentEp) return;
    const effectiveProvider = mode === "stills_8bit" ? "blender" : provider || visualProvider3D;
    if (mode === "clips" && effectiveProvider === "flow") {
      const targetDesc = fileName ? `clip "${fileName}"` : "semua Veo Hero Clips yang Missing";
      const ok = window.confirm(
        `Generate ${targetDesc} lewat Google Flow?\n\nIni menggunakan kredit Flow (batas max_credits = ${clipMaxCredits} per clip). Lanjutkan?`
      );
      if (!ok) return;
    }
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}/visuals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          provider: effectiveProvider,
          fileName: fileName || undefined,
          force,
          maxCredits: effectiveProvider === "flow" && mode === "clips" ? Number(clipMaxCredits) || 25 : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(`❌ ${data.error || "Gagal memulai Flow"}`);
        return;
      }
      setVisualJob(data);
      onToast(
        mode === "clips"
          ? "🎬 Auto-generate Veo Clips di Chrome Flow dimulai..."
          : "🎨 Auto-generate 3D Stills (0 kredit) di Chrome Flow dimulai..."
      );
    } catch (err) {
      onToast(`❌ ${err.message}`);
    }
  }

  async function handleUploadAsset(subdir, fileName, file) {
    if (!currentEp || !file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("subdir", subdir);
    fd.append("fileName", fileName);
    try {
      const res = await fetch(`/api/episodes/${currentEp.id}/assets`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload aset");
      onToast(`✅ Tersimpan: ${data.savedPath}`);
      await onRefresh();
    } catch (err) {
      onToast(`❌ ${err.message}`);
    }
  }

  async function handleStartRender(mode) {
    if (!currentEp) return;
    const res = await fetch(`/api/episodes/${currentEp.id}/render`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(`❌ ${data.error}`);
      return;
    }
    setRenderJob(data);
    onToast(`🎬 Render (${mode}) dimulai di background...`);
  }

  function copyText(text) {
    navigator.clipboard.writeText(text);
    onToast("📋 Prompt disalin ke clipboard.");
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Video</h1>
          <p className="page-sub">
            Alur produksi bertahap dengan review gate di setiap tab: Topic → Script &amp; Metadata → VO → Visual → Render.
          </p>
        </div>
        <div className="row">
          <select value={selectedEpId} onChange={(e) => setSelectedEpId(e.target.value)}>
            <option value="">-- Pilih Episode --</option>
            {episodes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.id} — {e.episode.title?.slice(0, 42)}
              </option>
            ))}
          </select>
          {currentEp && (
            <button
              className="btn"
              onClick={handleDeleteEpisode}
              title="Hapus Episode (pindah ke episodes/_trash/)"
              style={{ color: "#f87171", borderColor: "rgba(248,113,113,0.35)" }}
            >
              <Trash2 size={14} /> Hapus
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={() => {
              setStep("topic");
              setSelectedIdea(null);
            }}
          >
            <Plus size={14} /> New Episode
          </button>
        </div>
      </div>

      <div className="card">
        {/* 5-Tab Stepper */}
        <div className="tabs">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                className={`tab-btn ${step === s.id ? "active" : ""}`}
                onClick={() => setStep(s.id)}
              >
                <Icon size={14} /> {s.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: TOPIC & TITLE */}
        {step === "topic" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="grid-3">
              <div className="field">
                <label>Pilar Topik</label>
                <select value={pillar} onChange={(e) => setPillar(e.target.value)}>
                  {PILLARS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Style / Engine Animasi</label>
                <select value={engineMode} onChange={(e) => setEngineMode(e.target.value)}>
                  <option value="hyperframes_3d">3D Explainer — HyperFrames + Google Flow</option>
                  <option value="motlab_8bit_eng">8-Bit Engineering HUD — motlab (0 cr)</option>
                  <option value="motlab_8bit_bio">8-Bit Biology Cutaway — motlab (0 cr)</option>
                </select>
              </div>
              <div className="field">
                <label>Fokus / Arahan Tambahan (opsional)</label>
                <input
                  value={customHint}
                  onChange={(e) => setCustomHint(e.target.value)}
                  placeholder="mis: mitos kopi pagi, cara kerja ketel..."
                />
              </div>
            </div>

            <div className="row">
              <button className="btn btn-primary" onClick={handleGenerateIdeas} disabled={loadingIdeas}>
                <Sparkles size={14} />{" "}
                {loadingIdeas ? "Generating..." : ideas.length ? "Generate Ulang 5 Judul" : "Generate 5 Ide Judul"}
              </button>
              {currentEp && (
                <button className="btn" onClick={() => setStep("script")}>
                  Lanjut Edit Episode Aktif ({currentEp.id}) <ArrowRight size={14} />
                </button>
              )}
            </div>

            {ideas.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {ideas.map((idea, idx) => (
                  <div key={idx} className="card-subtle space-between" style={{ alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 14.5 }}>{idea.title}</div>
                      <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{idea.angle}</div>
                      <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 3, fontSize: 12.5 }}>
                        {(idea.myths || []).map((m, mi) => (
                          <div key={mi}>
                            <strong style={{ color: "var(--yellow)" }}>Mitos #{mi + 1}:</strong> {m}
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 6 }}>
                        Folder ID: <code>{idea.slug}</code>
                      </div>
                    </div>
                    <button className="btn btn-success btn-sm" onClick={() => handleSelectIdeaAndCreate(idea)}>
                      Pilih &amp; Buat Episode <ArrowRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCRIPT & METADATA */}
        {step === "script" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {!currentEp ? (
              <div style={{ color: "var(--muted)" }}>Pilih episode dulu atau buat baru di Tab 1.</div>
            ) : (
              <>
                <div className="space-between">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{currentEp.episode.title}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Modul: {(currentEp.episode.modules || []).length} · Estimasi Durasi Long:{" "}
                      {currentEp.deliverables.long.duration}s
                    </div>
                  </div>
                  <div className="row">
                    <button className="btn btn-polish" onClick={handleGenerateScript} disabled={generatingScript}>
                      <Sparkles size={14} />{" "}
                      {generatingScript ? "Generating Script..." : "Generate Script + Metadata (AI)"}
                    </button>
                    <button className="btn btn-primary" onClick={handleSaveScript} disabled={savingScript}>
                      <Save size={14} /> {savingScript ? "Menyimpan..." : "Simpan episode.json"}
                    </button>
                    <button className="btn btn-success" onClick={() => setStep("audio")}>
                      Approve &amp; Lanjut Audio <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                {/* Quick visual summary of modules */}
                {(currentEp.episode.modules || []).length > 0 && (
                  <div className="grid-3">
                    {currentEp.episode.modules.map((m, idx) => (
                      <div key={m.id} className="card-subtle">
                        <div className="badge badge-blue" style={{ marginBottom: 6 }}>
                          Modul #{idx + 1} · {m.id}
                        </div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{m.title}</div>
                        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                          {(m.beats || []).length} beats ·{" "}
                          {(m.beats || []).reduce((a, b) => a + Number(b.duration || 0), 0).toFixed(1)}s
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="field">
                  <label>
                    <span>Editor `episode.json` (Script, Beats, Visual Prompts &amp; Metadata)</span>
                    <span className="field-hint">Edit bebas lalu klik Simpan</span>
                  </label>
                  <textarea
                    rows={18}
                    style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }}
                    value={scriptJsonText}
                    onChange={(e) => setScriptJsonText(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: AUDIO (VO) */}
        {step === "audio" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {!currentEp ? (
              <div style={{ color: "var(--muted)" }}>Pilih episode dulu.</div>
            ) : (
              <>
                <div className="space-between">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>Voiceover &amp; Audio Preview</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Jalankan <code>scripts/tts_generate.py</code> untuk membuat VO &amp; <code>words.json</code>.
                    </div>
                  </div>
                  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                    <select
                      className="input"
                      style={{ width: "auto", minWidth: 190 }}
                      value={ttsTier}
                      onChange={(e) => setTtsTier(e.target.value)}
                      disabled={ttsJob.status === "running"}
                    >
                      <option value="local">Local GPU — OmniVoice Clone (0 cr)</option>
                      <option value="free">Free — Gemini TTS (0 cr)</option>
                      <option value="paid">Paid — ElevenLabs</option>
                    </select>
                    {ttsTier === "paid" && (
                      <>
                        <select
                          className="input"
                          style={{ width: "auto", minWidth: 215 }}
                          value={ttsVoice}
                          onChange={(e) => setTtsVoice(e.target.value)}
                          disabled={ttsJob.status === "running"}
                        >
                          <option value="CwhRBWXzGAHq8TQ4Fs17">Roger — Premade (Free/Paid API)</option>
                          <option value="JBFqnCBsd6RMkjVDRZzb">George — Premade (Free/Paid API)</option>
                          <option value="EXAVITQu4vr4xnSDxMaL">Sarah — Premade (Free/Paid API)</option>
                        </select>
                        <select
                          className="input"
                          style={{ width: "auto", minWidth: 205 }}
                          value={ttsModel}
                          onChange={(e) => setTtsModel(e.target.value)}
                          disabled={ttsJob.status === "running"}
                        >
                          <option value="eleven_multilingual_v2">Multilingual v2 (1 cr/char)</option>
                          <option value="eleven_flash_v2_5">Flash v2.5 (0.5 cr/char)</option>
                        </select>
                      </>
                    )}
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--muted)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={ttsForce}
                        onChange={(e) => setTtsForce(e.target.checked)}
                        disabled={ttsJob.status === "running"}
                      />
                      Force
                    </label>
                    <button
                      className="btn btn-primary"
                      onClick={handleRunTts}
                      disabled={ttsJob.status === "running"}
                    >
                      <Mic size={14} />{" "}
                      {ttsJob.status === "running"
                        ? "Generating VO..."
                        : ttsTier === "local"
                        ? "Generate VO (OmniVoice 0 cr)"
                        : ttsTier === "paid"
                        ? "Generate VO (ElevenLabs)"
                        : "Generate VO (Gemini Free)"}
                    </button>
                    <button
                      className="btn"
                      onClick={handleGenerateSfx}
                      disabled={generatingSfx || ttsJob.status === "running"}
                      title="Generate track Auto-SFX (whoosh, boom, UI tick) untuk Long & Shorts (0 kredit)"
                    >
                      <Sparkles size={14} /> {generatingSfx ? "Generating SFX..." : "Generate Auto-SFX (0 cr)"}
                    </button>
                    <button className="btn btn-success" onClick={() => setStep("visuals")}>
                      Approve &amp; Lanjut Visual <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                {(() => {
                  const ep = currentEp.episode || {};
                  const beats = [
                    ...(ep.intro?.beats || []),
                    ...(ep.modules || []).flatMap((m) => m.beats || []),
                    ...(ep.outro?.beats || []),
                  ];
                  const chars = beats.reduce((acc, b) => acc + ((b.narration || "").trim().length), 0);
                  const mult = ttsModel === "eleven_flash_v2_5" ? 0.5 : 1;
                  const estCredits = Math.round(chars * mult);
                  return (
                    <div className="card-subtle" style={{ fontSize: 12.5, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                      <span>
                        Total narasi: <strong>{chars.toLocaleString()} karakter</strong> ({beats.length} beats)
                      </span>
                      <span>
                        Estimasi biaya:{" "}
                        {ttsTier === "paid" ? (
                          <strong>~{estCredits.toLocaleString()} ElevenLabs credits</strong>
                        ) : ttsTier === "local" ? (
                          <strong>0 credits (OmniVoice Local RTX GPU)</strong>
                        ) : (
                          <strong>0 ElevenLabs credits (Gemini TTS Free)</strong>
                        )}
                      </span>
                    </div>
                  );
                })()}

                {ttsJob.logs?.length > 0 && <div className="log-box">{ttsJob.logs.join("\n")}</div>}

                <div className="grid-2">
                  {(currentEp.audioFiles || []).length === 0 ? (
                    <div className="card-subtle" style={{ color: "var(--muted)" }}>
                      Belum ada file audio di <code>episodes/{currentEp.id}/audio/</code>.
                    </div>
                  ) : (
                    currentEp.audioFiles.map((f) => (
                      <div key={f.name} className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div className="space-between">
                          <span style={{ fontWeight: 600, fontSize: 13 }}>{f.name}</span>
                          <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                            {(f.size / 1024).toFixed(0)} KB
                          </span>
                        </div>
                        <audio controls src={`/api/media/${currentEp.id}/audio/${f.name}`} style={{ width: "100%" }} />
                      </div>
                    ))
                  )}
                </div>

                {/* EDIT NASKAH VO & SUBTITLE (words.json) */}
                <div className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="space-between" style={{ flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${audioEditorTab === "narration" ? "btn-primary" : ""}`}
                        onClick={() => setAudioEditorTab("narration")}
                      >
                        <FileText size={13} /> Edit Naskah VO ({narrationDrafts.length} beats)
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${audioEditorTab === "subtitle" ? "btn-primary" : ""}`}
                        onClick={() => setAudioEditorTab("subtitle")}
                      >
                        <Mic size={13} /> Edit Subtitle / words.json ({subtitleWords.length} kata)
                      </button>
                    </div>
                    {audioEditorTab === "narration" ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleSaveNarrations}
                        disabled={savingNarrations}
                      >
                        <Save size={13} /> {savingNarrations ? "Menyimpan..." : "Simpan Naskah VO"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleSaveSubtitles}
                        disabled={savingSubtitles || subtitleWords.length === 0}
                      >
                        <Save size={13} /> {savingSubtitles ? "Menyimpan..." : "Simpan Subtitle (words.json)"}
                      </button>
                    )}
                  </div>

                  {audioEditorTab === "narration" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 420, overflowY: "auto", paddingRight: 4 }}>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        Perbaiki teks yang dibacakan TTS per beat. Setelah klik <strong>Simpan Naskah VO</strong>, klik <strong>Generate VO</strong> (dengan <em>Force</em>) untuk merekam ulang suara.
                      </div>
                      {narrationDrafts.map((row, idx) => (
                        <div key={`${row.section}-${row.modIdx}-${row.beatIdx}`} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div className="space-between" style={{ fontSize: 11.5, color: "var(--muted)" }}>
                            <strong>
                              #{idx + 1} · {row.label}
                            </strong>
                            <span>{row.duration}s</span>
                          </div>
                          <textarea
                            rows={2}
                            value={row.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNarrationDrafts((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, text: val } : it))
                              );
                            }}
                            style={{ fontSize: 12.5, lineHeight: 1.45 }}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        Perbaiki typo hasil transkrip Whisper di <code>audio/words.json</code> <strong>tanpa perlu generate ulang VO</strong>. Setelah simpan, cukup compile/render ulang di Tab 5.
                      </div>
                      {subtitleWords.length === 0 ? (
                        <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                          Belum ada <code>audio/words.json</code>. Jalankan <strong>Generate VO</strong> dulu.
                        </div>
                      ) : (
                        <>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                            <input
                              value={subFind}
                              onChange={(e) => setSubFind(e.target.value)}
                              placeholder="Cari kata typo (mis: Apolo)"
                              style={{ flex: "1 1 160px", fontSize: 12.5 }}
                            />
                            <input
                              value={subReplace}
                              onChange={(e) => setSubReplace(e.target.value)}
                              placeholder="Ganti jadi (mis: Apollo)"
                              style={{ flex: "1 1 160px", fontSize: 12.5 }}
                            />
                            <button type="button" className="btn btn-sm" onClick={handleFindReplaceSubtitles}>
                              Replace All
                            </button>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 6,
                              maxHeight: 360,
                              overflowY: "auto",
                              padding: 8,
                              borderRadius: 8,
                              background: "rgba(9, 14, 28, 0.55)",
                              border: "1px solid rgba(255,255,255,0.08)",
                            }}
                          >
                            {subtitleWords.map((w, wi) => (
                              <div
                                key={`${wi}-${w.start}`}
                                style={{
                                  display: "inline-flex",
                                  flexDirection: "column",
                                  gap: 2,
                                  background: "rgba(30,41,59,0.75)",
                                  border: "1px solid rgba(255,255,255,0.1)",
                                  borderRadius: 6,
                                  padding: "4px 6px",
                                }}
                              >
                                <input
                                  value={w.word}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSubtitleWords((prev) =>
                                      prev.map((it, i) => (i === wi ? { ...it, word: val } : it))
                                    );
                                  }}
                                  style={{
                                    width: Math.max(48, Math.min(180, (w.word?.length || 4) * 9 + 18)),
                                    padding: "2px 4px",
                                    fontSize: 12,
                                    fontWeight: 600,
                                    background: "transparent",
                                    border: "none",
                                    color: "var(--text, #f8fafc)",
                                  }}
                                />
                                <span style={{ fontSize: 9.5, color: "var(--muted)", textAlign: "center" }}>
                                  {Number(w.start || 0).toFixed(1)}s
                                </span>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: VISUAL ASSETS */}
        {step === "visuals" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {!currentEp ? (
              <div style={{ color: "var(--muted)" }}>Pilih episode dulu.</div>
            ) : (
              <>
                {/* MODE SWITCHER: Mode 8 bit vs Mode 3D */}
                <div className="space-between" style={{ flexWrap: "wrap", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--muted)" }}>Pilih Visual Mode:</span>
                    <div
                      style={{
                        display: "inline-flex",
                        padding: 4,
                        borderRadius: 10,
                        background: "var(--bg-subtle, rgba(255,255,255,0.04))",
                        border: "1px solid var(--border, rgba(255,255,255,0.1))",
                        gap: 4,
                      }}
                    >
                      <button
                        type="button"
                        className={`btn btn-sm ${currentEp.episode?.engine === "motlab_8bit" ? "btn-primary" : ""}`}
                        onClick={() =>
                          handleUpdateEpisodeEngine(
                            "motlab_8bit",
                            currentEp.episode?.pixelPreset || "engineering_hud"
                          )
                        }
                      >
                        Mode 8 bit
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${currentEp.episode?.engine !== "motlab_8bit" ? "btn-primary" : ""}`}
                        onClick={() => handleUpdateEpisodeEngine("hyperframes_3d")}
                      >
                        Mode 3D
                      </button>
                    </div>
                  </div>
                  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                    <button className="btn btn-sm" onClick={onRefresh}>
                      <RefreshCw size={14} /> Scan Folder
                    </button>
                    <button className="btn btn-success btn-sm" onClick={() => setStep("render")}>
                      Approve &amp; Lanjut Render <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                {currentEp.episode?.engine === "motlab_8bit" ? (
                  <>
                    {/* 8-BIT PRESET CARDS: Engineering vs Biological */}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
                        Pilih Preset Tema 8-Bit (<code>motlab</code> · 0 Kredit Flow)
                      </div>
                      <div className="grid-2" style={{ gap: 14 }}>
                        {PIXEL_PRESETS.map((preset) => {
                          const active = (currentEp.episode.pixelPreset || "engineering_hud") === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => handleUpdateEpisodeEngine("motlab_8bit", preset.id)}
                              style={{
                                position: "relative",
                                overflow: "hidden",
                                textAlign: "left",
                                padding: 16,
                                minHeight: 132,
                                borderRadius: 12,
                                background: preset.bgColor,
                                border: active
                                  ? `2px solid ${preset.accent}`
                                  : "1px solid var(--border, rgba(255,255,255,0.12))",
                                boxShadow: active ? `0 0 0 2px ${preset.accent}33` : "none",
                                cursor: "pointer",
                                color: "#f8fafc",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                gap: 10,
                              }}
                            >
                              {preset.renderArtwork()}
                              <div
                                style={{
                                  position: "absolute",
                                  inset: 0,
                                  background:
                                    "linear-gradient(90deg, rgba(9,14,28,0.92) 0%, rgba(9,14,28,0.78) 54%, rgba(9,14,28,0.22) 100%)",
                                  pointerEvents: "none",
                                }}
                              />
                              <div style={{ position: "relative", zIndex: 1, maxWidth: "66%" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <span
                                    style={{
                                      width: 16,
                                      height: 16,
                                      borderRadius: "50%",
                                      border: `2px solid ${active ? preset.accent : "#94a3b8"}`,
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {active && (
                                      <span
                                        style={{
                                          width: 8,
                                          height: 8,
                                          borderRadius: "50%",
                                          background: preset.accent,
                                        }}
                                      />
                                    )}
                                  </span>
                                  <span style={{ fontWeight: 800, fontSize: 15 }}>{preset.title}</span>
                                  {active && (
                                    <span
                                      className="badge"
                                      style={{
                                        background: `${preset.accent}26`,
                                        color: preset.accent,
                                        border: `1px solid ${preset.accent}66`,
                                        fontSize: 10.5,
                                      }}
                                    >
                                      Aktif
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11.5, color: "#cbd5e1", marginTop: 4 }}>{preset.subtitle}</div>
                                <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6, lineHeight: 1.4 }}>
                                  {preset.desc}
                                </div>
                              </div>
                              <div
                                style={{
                                  position: "relative",
                                  zIndex: 1,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <span style={{ fontSize: 10.5, color: "#94a3b8" }}>Palette:</span>
                                {preset.swatches.map((hex) => (
                                  <span
                                    key={hex}
                                    title={hex}
                                    style={{
                                      width: 14,
                                      height: 14,
                                      borderRadius: 3,
                                      background: hex,
                                      border: "1px solid rgba(255,255,255,0.28)",
                                      display: "inline-block",
                                    }}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* BLENDER 8-BIT GENERATE & BUILD BAR */}
                    <div className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                      <div className="space-between" style={{ flexWrap: "wrap", gap: 8 }}>
                        <span>
                          8-Bit Assets via <strong>Blender 5.2 GPU</strong> (<code>assets/stills_8bit/</code>):{" "}
                          <strong>
                            {(currentEp.assets?.stills8Bit || []).filter((s) => s.exists).length}/
                            {(currentEp.assets?.stills8Bit || []).length} ready
                          </strong>{" "}
                          · <strong>0 Kredit</strong>
                        </span>
                        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                          <button
                            className="btn btn-primary btn-sm"
                            disabled={
                              visualJob.status === "running" ||
                              (currentEp.assets?.stills8Bit || []).filter((s) => !s.exists).length === 0
                            }
                            onClick={() => handleRunFlowVisuals({ mode: "stills_8bit", provider: "blender" })}
                          >
                            <Sparkles size={13} />{" "}
                            {visualJob.status === "running" && visualJob.mode === "stills_8bit"
                              ? "Rendering via Blender..."
                              : `Auto-Generate Missing 8-Bit (Blender · ${(currentEp.assets?.stills8Bit || []).filter((s) => !s.exists).length}) · 0 cr`}
                          </button>
                          <button
                            className="btn btn-sm"
                            disabled={renderJob.status === "running"}
                            onClick={() => handleStartRender("compile")}
                          >
                            <PlayCircle size={13} /> {renderJob.status === "running" ? "Building..." : "Build 8-Bit Scenes"}
                          </button>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        Mode 8-Bit otomatis menggunakan <strong>Blender 5.2 (EEVEE Next + Freestyle 1px outline · 0 kredit)</strong> untuk merender aset 3D ber-bevel per scene, lalu <code>motlab</code> menambahkan HUD, karaoke subtitle &amp; SFX.
                      </div>
                    </div>

                    {flowStatus && (
                      <div className="card-subtle" style={{ fontSize: 12.5, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                        <span>
                          Status Google Flow:{" "}
                          {flowStatus.signedIn && flowStatus.inProject ? (
                            <strong style={{ color: "var(--success, #22c55e)" }}>Terhubung &amp; Siap</strong>
                          ) : (
                            <strong style={{ color: "var(--warning, #f59e0b)" }}>Belum Siap</strong>
                          )}
                          {flowStatus.plan ? ` · Plan: ${flowStatus.plan}` : ""}
                          {flowStatus.credits !== undefined && flowStatus.credits !== null ? ` · Sisa kredit: ${flowStatus.credits}` : ""}
                        </span>
                        {flowStatus.hint && <span style={{ color: "var(--muted)" }}>{flowStatus.hint}</span>}
                      </div>
                    )}

                    {(() => {
                      const hasVis = visualJob.logs?.length > 0;
                      const hasRen = renderJob.logs?.length > 0;
                      if (!hasVis && !hasRen) return null;
                      const showVis =
                        visualJob.status === "running" ||
                        (hasVis &&
                          renderJob.status !== "running" &&
                          (!hasRen || (visualJob.startedAt || "") >= (renderJob.startedAt || "")));
                      const activeLogs = showVis ? visualJob.logs : renderJob.logs;
                      const activeLabel = showVis
                        ? "Log: Auto-Generate 8-Bit Assets (Blender 5.2 GPU)"
                        : "Log: Build 8-Bit Scenes (motlab)";
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>{activeLabel}</div>
                          <div className="log-box">{activeLogs.join("\n")}</div>
                        </div>
                      );
                    })()}

                    {/* 8-BIT ASSET LIST (PREVIEW ONLY APPEARS AFTER GENERATION COMPLETES) */}
                    <div>
                      <div className="space-between" style={{ marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                        <div style={{ fontWeight: 700 }}>
                          List Asset — Mode 8 bit ({(currentEp.assets?.stills8Bit || []).filter((s) => s.exists).length}/
                          {(currentEp.assets?.stills8Bit || []).length} ready)
                        </div>
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>
                          Preset aktif:{" "}
                          <strong>
                            {PIXEL_PRESETS.find((p) => p.id === (currentEp.episode.pixelPreset || "engineering_hud"))?.title ||
                              "Engineering"}
                          </strong>
                        </span>
                      </div>
                      <div className="grid-3">
                        {(currentEp.assets?.stills8Bit || []).map((s) => (
                          <div key={s.src} className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div className="space-between" style={{ gap: 6 }}>
                              <code style={{ fontSize: 11.5 }}>{s.fileName}</code>
                              {s.exists ? (
                                <span className="badge badge-green">
                                  <CheckCircle2 size={11} /> Ready
                                </span>
                              ) : (
                                <span className="badge badge-amber">Missing</span>
                              )}
                            </div>
                            {/* Preview ONLY appears once the 8-bit still has been generated */}
                            {s.exists && (
                              <img
                                src={`/api/media/${currentEp.id}/${s.src}?v=${s.mtimeMs}`}
                                alt={s.fileName}
                                title="Klik untuk lihat full size"
                                onClick={() =>
                                  setLightboxImg({
                                    src: `/api/media/${currentEp.id}/${s.src}?v=${s.mtimeMs}`,
                                    title: `${s.fileName} — ${s.headline}`,
                                    pixelated: true,
                                  })
                                }
                                style={{
                                  width: "100%",
                                  height: 120,
                                  objectFit: "cover",
                                  borderRadius: 6,
                                  imageRendering: "pixelated",
                                  cursor: "zoom-in",
                                }}
                              />
                            )}
                            <div style={{ fontSize: 12, fontWeight: 600 }}>{s.headline}</div>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: "var(--muted)",
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              {s.narration || "(tanpa narasi)"}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--muted)" }}>
                              {s.segment} · {s.duration}s
                            </div>
                            {s.prompt && (
                              <div className="row" style={{ gap: 6 }}>
                                <button
                                  className="btn btn-sm btn-primary"
                                  style={{ flex: 1 }}
                                  disabled={visualJob.status === "running"}
                                  onClick={() =>
                                    handleRunFlowVisuals({
                                      mode: "stills_8bit",
                                      fileName: s.fileName,
                                      force: s.exists,
                                    })
                                  }
                                >
                                  <Sparkles size={12} /> Regenerate Asset
                                </button>
                                <button className="btn btn-sm" onClick={() => copyText(s.prompt)} title="Copy 8-Bit Prompt">
                                  <Copy size={12} />
                                </button>
                              </div>
                            )}
                            <label className="btn btn-sm" style={{ width: "100%" }}>
                              <Upload size={12} /> {s.exists ? "Ganti 8-Bit (Manual)" : "Upload 8-Bit (Manual)"}
                              <input
                                type="file"
                                accept="image/*"
                                style={{ display: "none" }}
                                onChange={(e) => handleUploadAsset("stills_8bit", s.fileName, e.target.files?.[0])}
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-between" style={{ flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>
                          List Asset — Mode 3D (HyperFrames · GATE 2A Stills &amp; GATE 2B Clips)
                        </div>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                          Pilih generator visual: <strong>Google Flow</strong> (AI Cloud) atau <strong>Blender 3D</strong> (Lokal RTX GPU · 0 kredit), atau upload manual ke <code>assets/</code>.
                        </div>
                      </div>
                      <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                        <div
                          style={{
                            display: "inline-flex",
                            padding: 3,
                            borderRadius: 8,
                            background: "var(--bg-subtle, rgba(255,255,255,0.04))",
                            border: "1px solid var(--border, rgba(255,255,255,0.1))",
                            gap: 4,
                          }}
                        >
                          <button
                            type="button"
                            className={`btn btn-sm ${visualProvider3D === "flow" ? "btn-primary" : ""}`}
                            onClick={() => setVisualProvider3D("flow")}
                          >
                            Google Flow
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${visualProvider3D === "blender" ? "btn-primary" : ""}`}
                            onClick={() => setVisualProvider3D("blender")}
                          >
                            Blender 3D (0 cr)
                          </button>
                        </div>
                        {visualProvider3D === "flow" && (
                          <button className="btn btn-sm" onClick={handleCheckFlowStatus} disabled={checkingFlow || visualJob.status === "running"}>
                            <RefreshCw size={14} /> {checkingFlow ? "Cek Flow..." : "Cek Status Flow"}
                          </button>
                        )}
                      </div>
                    </div>

                {flowStatus && (
                  <div className="card-subtle" style={{ fontSize: 12.5, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <span>
                      Status Google Flow:{" "}
                      {flowStatus.signedIn && flowStatus.inProject ? (
                        <strong style={{ color: "var(--success, #22c55e)" }}>Terhubung &amp; Siap</strong>
                      ) : (
                        <strong style={{ color: "var(--warning, #f59e0b)" }}>Belum Siap</strong>
                      )}
                      {flowStatus.plan ? ` · Plan: ${flowStatus.plan}` : ""}
                      {flowStatus.credits !== undefined && flowStatus.credits !== null ? ` · Sisa kredit: ${flowStatus.credits}` : ""}
                    </span>
                    {flowStatus.hint && <span style={{ color: "var(--muted)" }}>{flowStatus.hint}</span>}
                  </div>
                )}

                {visualJob.logs?.length > 0 && <div className="log-box">{visualJob.logs.join("\n")}</div>}

                {/* GATE 2A Stills */}
                <div>
                  <div className="space-between" style={{ marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                    <div style={{ fontWeight: 700 }}>
                      GATE 2A — 3D Stills ({currentEp.assets.stills.filter((s) => s.exists).length}/
                      {currentEp.assets.stills.length} ready)
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={
                        visualJob.status === "running" ||
                        currentEp.assets.stills.filter((s) => !s.exists).length === 0
                      }
                      onClick={() => handleRunFlowVisuals({ mode: "stills" })}
                    >
                      <Sparkles size={13} />{" "}
                      {visualJob.status === "running" && visualJob.mode === "stills"
                        ? "Generating Stills..."
                        : `Auto-Generate Missing Stills (${currentEp.assets.stills.filter((s) => !s.exists).length}) · 0 cr`}
                    </button>
                  </div>
                  <div className="grid-3">
                    {currentEp.assets.stills.map((s) => (
                      <div key={s.src} className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div className="space-between">
                          <code style={{ fontSize: 11.5 }}>{s.fileName}</code>
                          {s.exists ? (
                            <span className="badge badge-green">
                              <CheckCircle2 size={11} /> Ready
                            </span>
                          ) : (
                            <span className="badge badge-amber">Missing</span>
                          )}
                        </div>
                        {s.exists && (
                          <img
                            src={`/api/media/${currentEp.id}/${s.src}`}
                            alt={s.fileName}
                            title="Klik untuk lihat full size"
                            onClick={() =>
                              setLightboxImg({
                                src: `/api/media/${currentEp.id}/${s.src}`,
                                title: s.fileName,
                                pixelated: false,
                              })
                            }
                            style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 6, cursor: "zoom-in" }}
                          />
                        )}
                        {s.prompt && (
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              className="btn btn-sm btn-primary"
                              style={{ flex: 1 }}
                              disabled={visualJob.status === "running"}
                              onClick={() => handleRunFlowVisuals({ mode: "stills", fileName: s.fileName, force: s.exists })}
                            >
                              <Sparkles size={12} /> {s.exists ? "Regen Flow" : "Auto Flow"}
                            </button>
                            <button className="btn btn-sm" onClick={() => copyText(s.prompt)} title="Copy Prompt">
                              <Copy size={12} />
                            </button>
                          </div>
                        )}
                        <label className="btn btn-sm" style={{ width: "100%" }}>
                          <Upload size={12} /> {s.exists ? "Ganti Still (Manual)" : "Upload Still (Manual)"}
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={(e) => handleUploadAsset("stills", s.fileName, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* GATE 2B Veo Clips */}
                <div>
                  <div className="space-between" style={{ marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                    <div style={{ fontWeight: 700 }}>
                      GATE 2B — Veo Hero Clips ({currentEp.assets.clips.filter((c) => c.exists).length}/
                      {currentEp.assets.clips.length} ready)
                    </div>
                    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--muted)" }}>
                        Max cr/clip:
                        <input
                          type="number"
                          className="input"
                          min={0}
                          max={100}
                          value={clipMaxCredits}
                          onChange={(e) => setClipMaxCredits(e.target.value)}
                          disabled={visualJob.status === "running"}
                          style={{ width: 64, padding: "4px 6px", fontSize: 12 }}
                        />
                      </label>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={
                          visualJob.status === "running" ||
                          currentEp.assets.clips.filter((c) => !c.exists).length === 0
                        }
                        onClick={() => handleRunFlowVisuals({ mode: "clips" })}
                      >
                        <Sparkles size={13} />{" "}
                        {visualJob.status === "running" && visualJob.mode === "clips"
                          ? "Generating Clips..."
                          : `Auto-Generate Missing Clips (${currentEp.assets.clips.filter((c) => !c.exists).length})`}
                      </button>
                    </div>
                  </div>
                  <div className="grid-3">
                    {currentEp.assets.clips.map((c) => (
                      <div key={c.src} className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div className="space-between">
                          <code style={{ fontSize: 11.5 }}>{c.fileName}</code>
                          {c.exists ? (
                            <span className="badge badge-green">
                              <CheckCircle2 size={11} /> Ready
                            </span>
                          ) : (
                            <span className="badge badge-amber">Missing</span>
                          )}
                        </div>
                        {c.exists && (
                          <video
                            controls
                            muted
                            src={`/api/media/${currentEp.id}/${c.src}`}
                            style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 6, background: "#000" }}
                          />
                        )}
                        {c.prompt && (
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              className="btn btn-sm btn-primary"
                              style={{ flex: 1 }}
                              disabled={visualJob.status === "running"}
                              onClick={() => handleRunFlowVisuals({ mode: "clips", fileName: c.fileName, force: c.exists })}
                            >
                              <Sparkles size={12} /> {c.exists ? "Regen Flow" : "Auto Flow"}
                            </button>
                            <button className="btn btn-sm" onClick={() => copyText(c.prompt)} title="Copy Prompt">
                              <Copy size={12} />
                            </button>
                          </div>
                        )}
                        <label className="btn btn-sm" style={{ width: "100%" }}>
                          <Upload size={12} /> {c.exists ? "Ganti Clip (Manual)" : "Upload MP4 (Manual)"}
                          <input
                            type="file"
                            accept="video/mp4,video/*"
                            style={{ display: "none" }}
                            onChange={(e) => handleUploadAsset("clips", c.fileName, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 5: COMPILE & RENDER */}
        {step === "render" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {!currentEp ? (
              <div style={{ color: "var(--muted)" }}>Pilih episode dulu.</div>
            ) : (
              <>
                <div className="space-between">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      Compile &amp; Batch Render ({currentEp.episode?.engine === "motlab_8bit" ? "motlab 8-Bit WebCodecs" : "HyperFrames 3D"})
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {currentEp.episode?.engine === "motlab_8bit" ? (
                        <>
                          Menjalankan <code>build_motlab_episode.mjs</code> + <code>motlab render</code> (0 kredit) untuk 1 Long 16:9 +{" "}
                          {(currentEp.episode.modules || []).length} Shorts 9:16.
                        </>
                      ) : (
                        <>
                          Menjalankan <code>build_episode.mjs</code> + <code>hyperframes render</code> untuk 1 Long 16:9 +{" "}
                          {(currentEp.episode.modules || []).length} Shorts 9:16.
                        </>
                      )}
                    </div>
                  </div>
                  <div className="row">
                    <button
                      className="btn"
                      onClick={() => handleStartRender("compile")}
                      disabled={renderJob.status === "running"}
                    >
                      Compile HTML Only
                    </button>
                    <button
                      className="btn"
                      onClick={() => handleStartRender("long")}
                      disabled={renderJob.status === "running"}
                    >
                      Render Long Only
                    </button>
                    <button
                      className="btn"
                      onClick={() => handleStartRender("shorts")}
                      disabled={renderJob.status === "running"}
                    >
                      Render Shorts Only
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleStartRender("all")}
                      disabled={renderJob.status === "running"}
                    >
                      <PlayCircle size={14} />{" "}
                      {renderJob.status === "running" ? "Rendering..." : "Compile & Render All"}
                    </button>
                  </div>
                </div>

                {/* Output readiness summary */}
                <div className="grid-2">
                  <div className="card-subtle space-between">
                    <div>
                      <div style={{ fontWeight: 600 }}>Long-Form 16:9</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        {currentEp.deliverables.long.videoFile || "Belum dirender"}
                      </div>
                    </div>
                    {currentEp.deliverables.long.videoFile ? (
                      <span className="badge badge-green">Ready</span>
                    ) : (
                      <span className="badge badge-slate">Pending</span>
                    )}
                  </div>
                  <div className="card-subtle space-between">
                    <div>
                      <div style={{ fontWeight: 600 }}>Shorts 9:16</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        {currentEp.deliverables.shorts.filter((s) => s.videoFile).length}/
                        {currentEp.deliverables.shorts.length} file MP4 siap
                      </div>
                    </div>
                    <button className="btn btn-sm btn-success" onClick={onGoVideos}>
                      Buka Videos/Shorts <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                {renderJob.logs?.length > 0 && <div className="log-box">{renderJob.logs.join("\n")}</div>}
              </>
            )}
          </div>
        )}
      </div>
      <ImageLightbox image={lightboxImg} onClose={() => setLightboxImg(null)} />
    </div>
  );
}
