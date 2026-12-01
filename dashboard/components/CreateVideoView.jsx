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
} from "lucide-react";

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

  // Step 3: TTS + Auto-SFX job
  const [ttsJob, setTtsJob] = useState({ status: "idle", logs: [] });
  const [generatingSfx, setGeneratingSfx] = useState(false);
  const [ttsTier, setTtsTier] = useState("local"); // "local" (OmniVoice GPU) | "free" (Gemini TTS) | "paid" (ElevenLabs)
  const [ttsModel, setTtsModel] = useState("eleven_multilingual_v2");
  const [ttsVoice, setTtsVoice] = useState("CwhRBWXzGAHq8TQ4Fs17"); // Roger (Premade)
  const [ttsForce, setTtsForce] = useState(false);

  // Step 4: Visuals (Google Flow auto-gen)
  const [visualJob, setVisualJob] = useState({ status: "idle", logs: [] });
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

  async function handleRunFlowVisuals({ mode, fileName = "", force = false }) {
    if (!currentEp) return;
    if (mode === "clips") {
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
          fileName: fileName || undefined,
          force,
          maxCredits: mode === "clips" ? Number(clipMaxCredits) || 25 : 0,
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
              </>
            )}
          </div>
        )}

        {/* TAB 4: VISUAL ASSETS */}
        {step === "visuals" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {!currentEp ? (
              <div style={{ color: "var(--muted)" }}>Pilih episode dulu.</div>
            ) : currentEp.episode?.engine === "motlab_8bit" ? (
              <>
                <div className="space-between" style={{ flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      Visual Engine: 8-Bit Pixel-Art (<code>motlab</code> · 0 Kredit Flow)
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Semua scene digambar otomatis sebagai animasi pixel-art Canvas 270×480 + Telemetry HUD tanpa butuh stills/Veo dari Google Flow.
                    </div>
                  </div>
                  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                    <select
                      className="input"
                      style={{ width: "auto", fontSize: 12.5 }}
                      value={currentEp.episode.pixelPreset || "engineering_hud"}
                      onChange={(e) => handleUpdateEpisodeEngine("motlab_8bit", e.target.value)}
                    >
                      <option value="engineering_hud">Preset: 8-Bit Engineering HUD (@engineeredwithin1)</option>
                      <option value="biology_cutaway">Preset: 8-Bit Biology Cutaway (@8bit_sciences)</option>
                    </select>
                    <button
                      className="btn btn-sm"
                      onClick={() => handleUpdateEpisodeEngine("hyperframes_3d")}
                      title="Pindah ke mode 3D HyperFrames + Google Flow"
                    >
                      Switch ke 3D (Flow)
                    </button>
                    <button className="btn btn-success" onClick={() => setStep("render")}>
                      Approve &amp; Lanjut Render <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                <div className="card-subtle" style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                  <div className="space-between" style={{ flexWrap: "wrap", gap: 8 }}>
                    <span>
                      Total scene siap dikompilasi ke <code>build_motlab/</code>:{" "}
                      <strong>
                        {(currentEp.episode.intro?.beats?.length || 0) +
                          (currentEp.episode.modules || []).reduce((a, m) => a + (m.beats?.length || 0), 0) +
                          (currentEp.episode.outro?.beats?.length || 0)}{" "}
                        beats
                      </strong>{" "}
                      (1 Long 16:9 + {(currentEp.episode.modules || []).length} Shorts 9:16) · <strong>0 Kredit Flow</strong>
                    </span>
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={renderJob.status === "running"}
                      onClick={() => handleStartRender("compile")}
                    >
                      <Sparkles size={13} /> {renderJob.status === "running" ? "Building..." : "Build 8-Bit Scenes Sekarang"}
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    Setelah klik <strong>Build 8-Bit Scenes</strong>, kamu bisa langsung klik <strong>Approve &amp; Lanjut Render</strong> untuk ekspor MP4 16:9 &amp; 9:16 lewat <code>motlab</code> (WebCodecs), atau review frame-by-frame di <code>http://127.0.0.1:4173</code>.
                  </div>
                </div>

                {renderJob.logs?.length > 0 && <div className="log-box">{renderJob.logs.join("\n")}</div>}
              </>
            ) : (
              <>
                <div className="space-between" style={{ flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>Visual Assets (3D HyperFrames · GATE 2A Stills &amp; GATE 2B Veo Clips)</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Generate otomatis lewat Chrome Google Flow (<code>flow-mcp</code>) atau upload manual langsung ke <code>assets/</code>.
                    </div>
                  </div>
                  <div className="row" style={{ flexWrap: "wrap" }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => handleUpdateEpisodeEngine("motlab_8bit", "engineering_hud")}
                      title="Ganti episode ini ke mode 8-Bit Pixel-Art (motlab, 0 kredit Flow)"
                    >
                      Switch ke 8-Bit (motlab)
                    </button>
                    <button className="btn" onClick={handleCheckFlowStatus} disabled={checkingFlow || visualJob.status === "running"}>
                      <RefreshCw size={14} /> {checkingFlow ? "Cek Flow..." : "Cek Status Flow"}
                    </button>
                    <button className="btn" onClick={onRefresh}>
                      <RefreshCw size={14} /> Scan Folder
                    </button>
                    <button className="btn btn-success" onClick={() => setStep("render")}>
                      Approve &amp; Lanjut Render <ArrowRight size={14} />
                    </button>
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
                            style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 6 }}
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
    </div>
  );
}
