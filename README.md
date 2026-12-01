# Sains 60 Detik — Full-AI Video Production Studio

Local-first, code-driven video production studio untuk channel **Sains 60 Detik** ("Membuka Wawasan, Memahami Dunia") di **YouTube (Long-Form 16:9 & Shorts 9:16)** serta **Facebook Reels/Video (9:16)**.

---

## Arsitektur & Stack Utama

1. **Single Source of Truth (`episodes/<id>/episode.json`)**
   - Satu naskah modular (target long-form **3–5 menit**) menghasilkan **1 video Long-Form (16:9)** dan **2–3 klip Short/Reel (9:16)** yang diekstrak langsung dari master.
2. **Voice-Over Engine (3 Tier di Dashboard & CLI)**
   - **Local GPU — OmniVoice Clone (`--tier local`, DEFAULT · 0 kredit):** Menggunakan [`k2-fsa/OmniVoice`](https://github.com/k2-fsa/OmniVoice) (Apache-2.0, 0.6B) lokal di NVIDIA RTX 4060 CUDA (`../omnivoice/.venv`) dengan *zero-shot voice clone* permanen di `../assets/voices/sains60detik_voice.pt` + `faster-whisper` untuk `words.json`. Kecepatan ~1.2–2.3 dtk/klip, 0 biaya bulanan.
   - **Paid — ElevenLabs (`--tier paid`):** Menggunakan `/v1/text-to-speech/{voice_id}/with-timestamps` (*native word timestamps*). Mendukung premade voices (`Roger`, `George`, `Sarah` — aman untuk Free/Paid API) dengan pilihan model `eleven_flash_v2_5` (`0.5 cr/char`) atau `eleven_multilingual_v2` (`1 cr/char`).
   - **Free — Gemini TTS (`--tier free`):** Menggunakan Google AI Studio (`GEMINI_API_KEY`) + `faster-whisper`.
   - **Voicemaker.in (Opsional):** Terhubung di menu Account (`VOICEMAKER_API_KEY`) untuk daftar voice `id-ID` dan Speech-to-Text (butuh paket Developer API aktif untuk sintesis TTS).
3. **Visual Engine (Dual-Engine Selector di Dashboard — 3D vs 8-Bit)**
   - **Mode A — 3D Explainer (`hyperframes_3d`):** Google Flow Auto-Gen (`scripts/flow_generate_episode.mjs` + `../flow-mcp/`) untuk GATE 2A 3D Stills (0 cr) & GATE 2B Veo Hero Clips (auto re-download gratis) dirakit via **HyperFrames** (`engine/compiler/build_episode.mjs`) lengkap dengan `<audio id="sfx-track">`.
   - **Mode B — 8-Bit Pixel-Art (`motlab_8bit`, 0 Kredit Flow):** Dikompilasi via `scripts/build_motlab_episode.mjs` menjadi proyek `motlab` 16:9 Long + 9:16 Shorts dengan 2 preset (*Engineering HUD* ala `@engineeredwithin1` & *Biology Cutaway* ala `@8bit_sciences`), dirender via `motlab render` (WebCodecs) langsung ke `output/*.mp4`.
   - **Auto-SFX Generator (`scripts/sfx_generate.mjs`, 0 kredit):** Tersedia di Tab **3. Audio (VO)** untuk Mode A maupun Mode B — otomatis menghasilkan `sfx_master.wav` (Long) & `sfx_<modId>.wav` (Shorts) yang disinkronkan ke hook, chapter, badge, dan transisi beat.
4. **Studio Dashboard (`dashboard/`, Next.js — `http://localhost:3000`)**
   - **Create Video:** 5 langkah end-to-end (Topic → Script & Metadata → Audio VO → Visual Assets Auto-Flow → Compile & Render Long/Shorts/All).
   - **Videos/Shorts:** Preview MP4, AI Polish judul/deskripsi/tags (tanpa baris `Source :`), Upload & Schedule ke YouTube dengan **Datepicker + Dropdown Jam WIB + Quick-Pick Rekomendasi Playbook**.
   - **Calendar:** Kalender bulanan konten Uploaded & Scheduled lengkap dengan jam tayang WIB + tabel rekomendasi jadwal mingguan (Kamis `18:30–20:00 WIB` Long-Form; Selasa/Rabu/Jumat/Minggu `18:30 WIB` Shorts).
   - **Account & Integrations:** Koneksi YouTube OAuth 2.0, Google Flow Chrome Sync + Project ID, ElevenLabs, Voicemaker.in, Gemini API, dan Groq API lengkap dengan panduan setup.
   - **Live Sisa Kredit (Sidebar):** Monitoring real-time kuota ElevenLabs dan sinkronisasi kredit Google Flow.

---

## Quick Start

### 1. Jalankan Dashboard Studio
```bash
cd dashboard
npm install
npm run dev
# Buka http://localhost:3000
```

### 2. Konfigurasi `.env`
Salin `.env.example` ke `.env` (atau isi langsung lewat menu **Account** di dashboard):
```env
GEMINI_API_KEY=...
GROQ_API_KEY=...
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=CwhRBWXzGAHq8TQ4Fs17
VOICEMAKER_API_KEY=...
FLOW_PROJECT_ID=75f37628-085c-4e79-845f-94b6597b771a
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
YOUTUBE_REDIRECT_URI=http://localhost:3000/api/youtube/callback
```

### 3. Generate VO via CLI
```bash
# Default: OmniVoice Local GPU Clone (0 kredit, RTX CUDA)
python scripts/tts_generate.py episodes/ep01_mitos_pesawat_terbang --tier local

# Alternatif: ElevenLabs (Flash v2.5 = 0.5 cr/char)
python scripts/tts_generate.py episodes/ep01_mitos_pesawat_terbang --tier paid --model eleven_flash_v2_5

# Alternatif: Gemini TTS
python scripts/tts_generate.py episodes/ep01_mitos_pesawat_terbang --tier free
```

### 4. Auto-Generate Visuals via Google Flow CLI
```bash
# Cek status login & sisa kredit Chrome Flow
node scripts/flow_generate_episode.mjs --mode status

# Generate semua 3D Stills yang Missing (0 kredit, auto re-download jika sudah ada di Flow)
node scripts/flow_generate_episode.mjs episodes/ep01_mitos_pesawat_terbang --mode stills

# Generate Veo Hero Clips (dengan batas max_credits)
node scripts/flow_generate_episode.mjs episodes/ep01_mitos_pesawat_terbang --mode clips --max-credits 25
```

### 5. Catatan Hardware & Deployment
- **Local-First:** Aplikasi ini mengandalkan Chrome CDP (`flow-mcp`), Python + PyTorch CUDA (`omnivoice`), `ffmpeg`, `faster-whisper`, dan disk lokal, sehingga **tidak cocok untuk serverless Vercel/Netlify**. Untuk akses jarak jauh dari HP/laptop lain, gunakan **Tailscale** atau **Cloudflare Tunnel** ke PC lokal.
- **Manajemen VRAM (RTX 4060 8 GB):** Jalankan sintesis VO OmniVoice (~4–6 GB VRAM) secara bergantian dengan render GPU berat (`Hyperframes` / `motlab` export) — VRAM dilepas otomatis begitu sintesis selesai.
