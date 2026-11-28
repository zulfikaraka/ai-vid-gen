# VidGen Remote Control — Design Spec

- **Tanggal:** 2026-11-28
- **Status:** disetujui user (desain bagian 1–4 + opsi hibrida researcher)
- **Repo:** `D:\Werk\Hermes\AI Vid Gen\ai-vid-gen` (branch `main`)
- **Tujuan dokumen:** kontrak implementasi. Semua keputusan di sini mengikat; implementasi plan dibuat terpisah.

---

## 1. Tujuan

Dua alur remote yang dijalankan dari HP via Telegram, di atas app lokal `ai-vid-gen`:

1. **Production** — perintah singkat dari HP menjalankan satu episode penuh, **berhenti di setiap tahap** untuk konfirmasi (lanjut / revisi / batal).
2. **Uploader** — agen menampilkan **paket video** (1 long + 3 short) yang siap posting, user memilih paket, memberi jadwal tanggal+jam per video, dan upload hanya setelah summary dikonfirmasi.

## 2. Non-tujuan

- Tidak membuat bot Telegram baru, tidak membuka tunnel/port forwarding, tidak mengekspos `localhost:3000` ke internet.
- Tidak mengubah UI dashboard Next.js selain yang eksplisit di §8.
- Tidak menggantikan alur produksi manual di dashboard; keduanya memakai state file yang sama.
- Tidak ada auto-publish `public`. Semua upload `private` + `publishAt`.
- Tidak menyentuh project Clipper AI maupun pipeline lama `productions/` + `pipeline.mjs` (tetap seperti sekarang, tidak dipakai alur baru).

## 3. Fakta lingkungan (terverifikasi 2026-11-28)

| Fakta | Bukti |
|---|---|
| Gateway Hermes jalan, Telegram `connected`, 8 profil dilayani | `gateway_state.json`: `platforms.telegram.state=connected`, `served_profiles[8]` |
| Topic Telegram DM user: 277846, 277841, 277760, 277728 | `channel_directory.json` |
| `gateway.profile_routes` masih kosong → semua pesan Telegram masuk ke profil `default` | `hermes config get gateway.profile_routes` → `[]` |
| Dashboard `next dev -p 3000` sedang mati, API tanpa auth, bind localhost | `curl 127.0.0.1:3000` gagal |
| Job state dashboard disimpan di `globalThis` Map (hilang saat restart/HMR) | `app/api/episodes/[id]/{render,tts,visuals}/route.js` |
| Upload YouTube sudah mendukung `publishAt` (`private` + ISO), thumbnail long-form, manifest `youtube_uploads.json` | `dashboard/lib/youtube.js` |
| 2 episode nyata sudah terjadwal seluruhnya (7 video `private` + publishAt) | `episodes/*/output/youtube_uploads.json` |
| Kuota YouTube (aturan resmi per 2026-11-12) | `videos.insert` punya **bucket sendiri: 100 call/hari, biaya 1 unit/call**; `thumbnails.set` 50 unit dan `videos.list` 1 unit dari pool bersama **10.000 unit/hari**; reset tengah malam **Pacific Time** (≈08:00 WIB). Sumber: developers.google.com/youtube/data/determine_quota_cost |
| `hermes send -t telegram:<chat>:<thread>` bisa kirim pesan/media tanpa agent | `hermes send --help` |

**Konsekuensi desain:** pusat kendali adalah **CLI lokal** yang tidak butuh dashboard hidup; Hermes hanya dispatcher + notifier. Semua state di file, bukan di memori agent atau `globalThis`.

## 4. Arsitektur

```
HP (Telegram)  ──pesan──▶  Gateway Hermes  ──route──▶  profil `vidgen`
                                                        │ (turn singkat, detik)
                                                        │ 1. baca jobs/<slug>.json
                                                        │ 2. jalankan `node scripts/vidgen.mjs <cmd>`
                                                        │ 3. balas ringkasan + pilihan
                                                        ▼
                                              scripts/vidgen.mjs  (CLI, sumber kebenaran)
                                                        │
                                    ┌───────────────────┼────────────────────┐
                                    ▼                   ▼                    ▼
                            jobs/<slug>.json     episodes/<slug>/     proses detached
                            (state + gate)        status.json          (Flow / render)
                                                        │
                                                        └──selesai/gagal──▶ `hermes send` ──▶ HP
```

Aturan arsitektur:

- **Agent tidak pernah menahan proses panjang.** Stage > 60 detik (`clips`, `render`, `research`) dijalankan detached; runner menulis `status.json` lalu push notifikasi via `hermes send`.
- **Agent tidak menyimpan state di konteks.** Setiap turn dimulai dengan membaca `jobs/<slug>.json`; riwayat chat bukan sumber kebenaran.
- **Gate adalah file.** Stage yang butuh biaya/risiko menolak jalan (exit code 2) sampai gate-nya `approved` di state file.
- **Idempotent.** Stage yang sudah tercatat sukses di `status.json` di-skip; resume setelah reboot = jalankan stage berikutnya.

## 5. State machine & gate

Urutan stage dan gate (gate selalu **setelah** artifact ada, kecuali `clips_quote` yang **sebelum** biaya):

| # | Stage | Gate | Artifact | Biaya |
|---|---|---|---|---|
| 1 | `candidates` | `pick` | `jobs/<slug>.json#candidates` | 0 |
| 2 | `research` | `research` | `jobs/<slug>.research.json` | 0 |
| 3 | `script` | `script` | `episodes/<slug>/episode.json` + `google_flow_prompts.md` | 0 |
| 4 | `vo` | `vo` | `episodes/<slug>/audio/vo_*.mp3` + `audio/words.json` | 0 (Gemini) / berbayar (ElevenLabs, opt-in) |
| 5 | `stills` | `stills` | `assets/stills/*.png` | 0 |
| 6 | `quote` | `clips_quote` | `creditQuote` di state | 0 (preflight saldo Flow) |
| 7 | `clips` | `clips` | `assets/clips/*.mp4` | kredit Flow (`max_credits`) |
| 8 | `render` | `final` | `output/*_long_16x9.mp4` + 3 `*_short_*_9x16.mp4` | 0 |
| — | (query) | `upload` | `jobs/<slug>.json#upload` | 0 |

Transisi:

```
candidates ─pick_ok→ research ─research_ok→ script ─script_ok→ vo ─vo_ok→ stills ─stills_ok→
clips_quote ─quote_ok→ clips ─clips_ok→ render ─final_ok→ package_ready → [uploader flow]
```

Aturan:

1. `stage <name>` **ditolak** (exit 2) bila gate prasyarat belum `approved`. Tabel prasyarat ada di §6.
2. `gate <name> --reject --note "..."` mengembalikan state ke stage sebelum gate itu dan menyimpan catatan revisi; stage berikutnya menerima `--instruction` dari catatan terakhir.
3. Maksimum **2 kegagalan teknis** (bukan revisi) pada stage yang sama → state `blocked`, agent berhenti dan melapor penyebab nyata. Tidak ada retry buta.
4. Gate `clips_quote` **wajib** memuat `credits` dan `balanceBefore` (diisi perintah `quote` dari `flow_generate_episode.mjs --mode status`). Bila saldo < quote → state `blocked`.
5. Revisi tidak membatasi jumlah, tapi setiap revisi dicatat di `gates[]` dengan timestamp.

## 6. Skema data

### 6.1 `jobs/<slug>.json` — state utama

```json
{
  "slug": "ep02_mitos_kopi_pagi",
  "title": "Kopi Pagi Bikin Ngantuk?",
  "pillar": "health",
  "createdAt": "2026-11-28T14:00:00+07:00",
  "updatedAt": "2026-11-28T14:31:00+07:00",
  "stage": "awaiting_script",
  "selected": { "n": 2, "slug": "ep02_mitos_kopi_pagi", "title": "..." },
  "candidates": [
    { "n": 1, "slug": "...", "title": "...", "angle": "...", "myths": ["...","...","..."], "hook": "..." }
  ],
  "creditQuote": null,
  "gates": [
    { "gate": "pick", "decision": "approve", "select": 2, "note": null, "at": "..." },
    { "gate": "script", "decision": "reject", "note": "revisi: hook mod2 terlalu lebay", "at": "..." }
  ],
  "failures": { "script": 1 },
  "upload": null,
  "artifacts": { "script": "episodes/<slug>/episode.json" }
}
```

`stage` bernilai salah satu: `awaiting_pick`, `awaiting_research`, `awaiting_script`, `awaiting_vo`, `awaiting_stills`, `awaiting_clips_quote`, `awaiting_clips`, `awaiting_final`, `package_ready`, `blocked`. Nilai ini adalah **status tunggu** (posisi agent menunggu keputusan user), bukan nama stage eksekusi di §5; pemetaannya: `awaiting_pick`→stage `candidates` selesai, `awaiting_research`→`research`, dan seterusnya.

`upload` (diisi flow uploader):

```json
{
  "schedules": { "long": "2026-12-05T19:00:00+07:00", "mod1_x": "...", "mod2_y": "...", "mod3_z": "..." },
  "confirmedAt": "2026-12-04T21:10:00+07:00",
  "results": { "long": {"videoId":"...","url":"...","verifiedAt":"..."} },
  "quotaUnits": 6400
}
```

### 6.2 `jobs/<slug>.research.json` — dossier dari profil `researcher`

```json
{
  "slug": "...",
  "question": "pertanyaan utama video",
  "verdict": { "score": 88, "notes": "..." },
  "claims": [
    { "claim": "klaim inti",
      "classification": "verified | contested | uncertain",
      "sources": [ { "title": "...", "url": "...", "publisher": "...", "accessedAt": "2026-11-28" } ] }
  ],
  "risks": ["..."],
  "sources": [ { "title": "...", "url": "...", "publisher": "...", "accessedAt": "..." } ]
}
```

Aturan yang **tidak boleh dilanggar**: `classification` disimpan apa adanya dan diteruskan ke prompt script. `<3` sumber relevan atau ada klaim `verified` dengan `<2` sumber independen → CLI menandai `research` gagal (exit 3), agent melapor ke user, tidak lanjut ke `script`.

### 6.3 `episodes/<slug>/status.json` — bukti eksekusi

Append-only, satu entri per stage-run:

```json
{
  "slug": "...",
  "runs": [
    { "stage": "clips", "startedAt": "...", "finishedAt": "...", "exitCode": 0, "pid": 41232,
      "logPath": "jobs/logs/<slug>/clips.log", "summary": "5 clips, 15 credits" }
  ]
}
```

`stage` dianggap selesai bila ada entri terakhir dengan `exitCode: 0` **dan** artifact-nya ada di disk (CLI memverifikasi keduanya).

### 6.4 `jobs/upload-quota.json`

```json
{ "date": "2026-12-05", "inserts": 4, "units": 250 }
```

`date` memakai tanggal **Pacific Time** (bukan WIB) karena di situlah kuota di-reset; CLI menghitung tanggal PT dari waktu sekarang, bukan dari jam lokal. `inserts` = jumlah `videos.insert` hari itu (bucket 100/hari). `units` = biaya dari pool 10.000/hari (thumbnail 50 per long-form, `videos.list` 1 per verifikasi).

## 7. Kontrak CLI `scripts/vidgen.mjs`

Dipanggil agent via `terminal`. Semua perintah mencetak **satu objek JSON** ke stdout (`--json` default on), log manusia ke stderr, dan menulis file state.

```
new        --title "<judul/hint>" [--pillar tech|health|physics|history] [--hint "..."] [--slug <slug>]
status     <slug>
stage      <slug> <stage> [--instruction "..."] [--file <nama>] [--force] [--max-credits N] [--dry-run]
quote      <slug> [--clips N]
gate       <slug> <gate> --approve [--select N] [--note "..."] | --reject --note "..."
packages
schedule   <slug> --long "YYYY-MM-DD HH:mm" --mod1 "..." --mod2 "..." --mod3 "..."
upload     <slug> [--dry-run]
resume     <slug>
```

Detail perintah yang tidak boleh diinterpretasi lain:

- **`new`**: `--pillar` default `tech` (sama dengan API sekarang). Agent menanyakan pillar hanya bila pesan user tidak menyebut topik **dan** tidak menyebut pilar. Slug diambil dari kandidat #1, atau dari `--slug`; bila folder `episodes/<slug>` sudah ada → exit 3.
- **`quote`**: preflight `flow_generate_episode.mjs --mode status` (saldo Flow), hitung `credits = clips × VIDGEN_CREDIT_PER_CLIP` (default 3, cap `VIDGEN_MAX_CREDITS_PER_EPISODE` default 60), tulis `creditQuote`, tidak membelanjakan kredit.
- **`packages`**: output `{"ok":true,"ready":[{"n":1,"slug":"...","title":"...","long":{...},"shorts":[{...}]}],"scheduledCount":2,"quota":{"used":0,"date":"..."}}`; `n` adalah nomor yang dipakai user untuk memilih.
- **`schedule`**: hanya menyimpan usulan `upload.schedules`; tidak mengunggah apa pun.
- **`upload`**: menolak (exit 2) tanpa `gate upload --approve`; exit 4 bila YouTube/API gagal; exit 3 bila ada `publishAt` yang bentrok dengan record lama.
- **Provider AI gagal total** (`antigravity`, `groq`, `gemini` semuanya error) pada `new`/`script` → exit 4 dengan pesan provider asli, bukan pesan generik.

Prasyarat gate per stage (dipakai CLI untuk menolak, exit 2):

| Stage | Gate prasyarat |
|---|---|
| `research` | `pick: approve` |
| `script` | `research: approve` |
| `vo` | `script: approve` |
| `stills` | `vo: approve` |
| `clips` | `stills: approve` **dan** `clips_quote: approve` |
| `render` | `clips: approve` |
| `upload` | `final: approve` **dan** `upload: approve` (dengan semua `schedules` terisi) |

Exit code: `0` sukses; `2` menunggu gate; `3` prasyarat/data tidak valid; `4` kegagalan eksternal (Flow/Chrome/YouTube); `1` error tak terduga.

Bentuk output (contoh `status`):

```json
{
  "ok": true, "slug": "ep02_...", "stage": "awaiting_script",
  "needs": ["gate script"], "artifacts": { "script": "episodes/..." },
  "next": "vidgen gate ep02_... script --approve",
  "failures": { "script": 1 }
}
```

`--dry-run` menjalankan seluruh logika state/gate tapi **tidak** memanggil Flow, TTS, render, atau YouTube; executor mencatat `"[dry-run]"` pada log dan tetap menulis `status.json` dengan `exitCode: 0`. Untuk `research` dry-run, dossier fixture dipakai (tidak men-dispatch `hermes -p researcher`).

## 8. Perubahan pada kode yang ada

Hanya empat perubahan, semuanya aditif/kecil:

1. **`dashboard/lib/paths.js` (baru)** — `PROJECT_ROOT` dari `import.meta.url` (`dashboard/lib` → naik 2 level), bukan `process.cwd()`. `store.js` mengimpor ini (menggantikan `DASHBOARD_ROOT/PROJECT_ROOT` berbasis `process.cwd()`), supaya CLI dan dashboard menghasilkan path sama tanpa `chdir`. Tidak ada perubahan perilaku untuk dashboard karena `cwd`-nya memang `dashboard/`.
2. **`dashboard/lib/ai.js`** — `generateEpisodeScript({..., research, instruction})`: menyuntikkan ringkasan dossier (klaim + klasifikasi + sumber) dan, bila ada, instruksi revisi ke prompt; prompt melarang mengarang angka/nama yang tidak ada di dossier. Tanpa argumen baru, perilaku identik dengan sekarang.
3. **`dashboard/app/api/ai/script/route.js`** — menerima `instruction` dan `researchRef` (path relatif `jobs/<slug>.research.json`) dan meneruskannya ke `generateEpisodeScript`.
4. **`dashboard/lib/youtube.js`** — `uploadDeliverableToYoutube` menerima parameter opsional `youtubeFactory` (default `google.youtube`), dan `verifyUpload(videoId, expected)` memakai `videos.list(part=id,snippet,status)` untuk read-back. Default perilaku tidak berubah.

Tidak ada endpoint baru, tidak ada auth baru, tidak ada perubahan pada `page.jsx`.

## 9. Integrasi `researcher`

1. Agent `vidgen` memanggil, detached:
   `hermes -p researcher chat -q "<brief>"` dengan brief berisi: slug, judul terpilih, 3 mitos, pertanyaan utama, **path output absolut** `D:\Werk\Hermes\AI Vid Gen\ai-vid-gen\jobs\<slug>.research.json`, dan skema JSON §6.2.
2. Profil `researcher` menulis file itu sendiri (ia punya toolset file/terminal/web). Agent tidak menyusun dossier sendiri.
3. Agent poll file (maks 10 menit, interval 20 detik). File valid → stage `research` selesai; tidak muncul / JSON invalid → satu retry dengan brief yang sama; gagal lagi → `blocked` + lapor penyebab.
4. `classification` dan `risks` diteruskan **apa adanya** ke prompt script dan ke ringkasan gate `research` di Telegram. Agent tidak boleh menaikkan keyakinan klaim.
5. Bila dossier memuat klaim `contested`/`uncertain` pada kesimpulan utama → gate `research` wajib menyebutnya sebagai peringatan eksplisit (human review).

## 10. Flow uploader

State: `awaiting_final` → (gate `final`) → `package_ready` → `schedule` → gate `upload` → `upload` → `uploaded`.

1. **Daftar paket** (`vidgen packages`) membaca `episodes/*/episode.json` + `output/` + `youtube_uploads.json` lewat `lib/vidgen/packages.mjs` (root-aware, tidak bergantung `process.cwd()`):
   - `ready` — `deliverables.long.videoFile` ada **dan** 3 short ada **dan** `uploadRecord == null`.
   - `scheduled` — ada `uploadRecord.publishAt` di masa depan.
   - `published` — `publishAt` sudah lewat.
   Agent hanya menampilkan `ready` (+ jumlah `scheduled` sebagai info satu baris).
2. **Identifier**: nomor urut dalam daftar + judul; `slug` diterima sebagai input alternatif.
3. **Jadwal**: input `YYYY-MM-DD HH:mm` dianggap **WIB (+07:00)**; ISO ber-offset juga diterima. Ditolak bila `< now + 2 menit`, atau bila ada video yang belum punya jadwal.
4. **Summary wajib**: `schedule` hanya menyimpan usulan; `upload` menolak (exit 2) sampai `gate upload --approve`. Summary memuat: judul tiap video (potong 60 char), jadwal WIB + ISO, `privacy: private → publishAt`, thumbnail long-form (ada/tidak), total unit kuota, sisa kuota hari itu.
5. **Kuota**: guard memakai dua batas resmi YouTube — `inserts + jumlah video paket > 100` → tolak; `units + (50 × jumlah long) + jumlah video (verifikasi) > 9.500` → tolak (margin 500 dari 10.000). Tanggal kuota dihitung dalam **Pacific Time**, bukan WIB. Kuota tidak bisa dibaca dari API; CLI menghitungnya sendiri di `jobs/upload-quota.json` dan angka riil hanya bisa dilihat di Google Cloud Console → **IAM & Admin → Quotas** (filter `YouTube Data API v3`).
6. **Idempotent**: upload per deliverable, `recordUpload()` setelah masing-masing sukses. Deliverable yang sudah punya record dengan `publishAt` sama → skip; dengan `publishAt` berbeda → exit 3 (butuh keputusan user, jangan menimpa).
7. **Verifikasi**: setelah `videos.insert`, `verifyUpload(videoId, {title, publishAt})`; `publishAt` harus sama dalam toleransi ±60 detik dan `privacyStatus == private`. Gagal verifikasi → tandai `unverified` di state, laporkan, jangan klaim sukses.
8. **Kegagalan parsial**: paket 4 video, video ke-3 gagal → state menyimpan `results` 1–2, `resume` melanjutkan dari video ke-3.

## 11. Permukaan Telegram

### 11.1 Profil & routing

- Profil baru **`vidgen`** (`hermes profile create vidgen --clone --description "Remote production & uploader Sains 60 Detik"`), lalu tulis `SOUL.md` sendiri (identitas: operator remote; larangan: tanpa gate tidak boleh belanja kredit, tanpa konfirmasi tidak boleh upload, tidak boleh menaikkan keyakinan klaim riset).
- Toolset profil `vidgen`: `terminal`, `file`, `skills`. **Tanpa** `browser`, **tanpa** MCP `flow` (kredit hanya lewat CLI yang mencatat `max_credits`).
- Topic Telegram baru (dibuat user): misal "VidGen". Setelah user mengirim 1 pesan di topic itu, thread id dibaca dari `channel_directory.json` / `hermes send --list telegram`.
- Routing ditambahkan ke `gateway.profile_routes` (list di `config.yaml`). Karena `hermes config set` tidak menulis list, edit dilakukan dengan skrip Python + backup `config.yaml.bak-<ts>`, lalu `hermes gateway restart`, diverifikasi lewat `gateway_state.json` (`served_profiles`) dan satu pesan uji nyata.

```yaml
gateway:
  profile_routes:
    - name: vidgen-telegram
      platform: telegram
      chat_id: "1141406029"
      thread_id: "<thread_id topic VidGen>"
      profile: vidgen
```

- Target notifikasi runner disimpan di `ai-vid-gen/.env` sebagai `VIDGEN_TELEGRAM_TARGET=telegram:1141406029:<thread_id>` (gitignored).

### 11.2 Perintah yang dikenali

`bikin video baru` / `topik <pillar>` · `lanjut` · `revisi: <catatan>` · `pilih <n>` · `status` · `batal` · `video siap upload` · `jadwal` (jawaban tanggal+jam) · `konfirmasi upload` · `stop`.

Skill `vidgen-telegram` (di profil `vidgen`) memetakan kalimat bebas ke perintah CLI; ambiguitas → satu pertanyaan klarifikasi, bukan tebakan.

### 11.3 Format pesan (data-only, tanpa narasi arsitektur)

```
🎬 ep02_mitos_kopi_pagi — 5 kandidat
1. Kopi Pagi Bikin Ngantuk? (health)
   Mitos: kopi bikin dehidrasi · kopi picu jantung · kopi bikin gemuk
2. ...

Pilih nomor, atau "revisi: <arahan>".
```

```
📝 Script siap — 3 modul / 12 beat / total 3:14
M1 Kopi bikin dehidrasi — 4 beat, 61s
M2 ...
Kredit: stills 0 · clips 5 × 3 = 15 (sisa saldo 42)
Lanjut / revisi: <arahan>
```

```
🖼 Stills 6/6 (0 kredit) [lampiran foto]
Lanjut / revisi: <file atau arahan>
```

```
✅ ep02 — final.mp4 3:12 · 44 MB · 4 video (1 long + 3 short)
Status: ready to post
```

Media: stills dikirim sebagai `MEDIA:` (maks 6 per pesan); preview final memakai klip 15 detik 480p karena batas video bot Telegram 50 MB.

## 12. Error handling & resume

- Setiap pemanggilan stage menulis log ke `jobs/logs/<slug>/<stage>.log` dan entri `status.json` (mulai, selesai, exit code, ringkasan).
- 2 kegagalan teknis (bukan revisi) pada stage yang sama → `blocked`, satu notifikasi Telegram berisi penyebab nyata + log path. Tidak ada klaim sukses palsu.
- `resume <slug>` menghitung stage berikutnya dari `status.json` + `jobs/<slug>.json`, menolak bila gate belum ada.
- Reboot/kill runner: state tidak hilang; agent menjalankan `status` lalu `resume`.
- Proses detached wajib memakai `windowsHide: true`, menulis log ke file, dan menutup dengan exit code. Tidak ada proses yang bergantung pada sesi chat.

## 13. Keamanan

- Tidak ada endpoint jaringan baru; dashboard tetap `127.0.0.1` (bila dijadikan service: `next build && next start` dengan `HOSTNAME=127.0.0.1`).
- Kredit Flow hanya bisa dibelanjakan lewat `stage clips`, yang mensyaratkan gate `clips_quote` **dan** selalu mengirim `--max-credits` (default 25, cap keras 60 per episode).
- Upload hanya `private` + `publishAt`; `public` tidak diimplementasikan di CLI.
- `.env` menyimpan hanya kredensial/target; state & konfigurasi di file lain.
- Agent `vidgen` tidak punya MCP `flow` dan tidak punya `browser`, sehingga jalur termurah untuk membelanjakan kredit tetap gate file.

## 14. Testing

Unit (`node --test tests/vidgen/`), murni tanpa proses eksternal:

1. `gate-transitions` — setiap stage menolak jalan tanpa gate prasyarat (exit 2).
2. `revision-loop` — reject menulis catatan, stage berikutnya menerima `--instruction`.
3. `schedule-parse` — `2026-12-05 19:00` → `2026-12-05T19:00:00+07:00`; tolak masa lalu/format salah.
4. `quota-guard` — 4 video = 4 insert + 200 unit (1 thumbnail long + 4 verifikasi) → lolos; paket ke-97 dalam satu hari ditolak; reset mengikuti tanggal Pacific Time (bukan WIB).
5. `package-readiness` — fixture episode: `ready` / `scheduled` / `published` dari `youtube_uploads.json`.
6. `upload-idempotency` — skip record dengan publishAt sama, tolak publishAt berbeda (fake YouTube client).
7. `research-validation` — `<3` sumber / klaim `verified` dengan 1 sumber → exit 3.
8. `message-render` — tiap gate menghasilkan teks yang memuat field wajib (judul, biaya, pilihan).

Integrasi (dry-run, memakai fixture salinan `ep01_mitos_charging_hp` yang asetnya lengkap):

9. `new → candidates → pick → research → script → vo → stills → clips_quote → clips → render → package_ready` semua `--dry-run`, `status.json` berisi 7 entri, `packages` menampilkan `ready`.
10. Kill runner di tengah `render` → `status` melaporkan stage `render` belum selesai → `resume` mengulang `render` saja.

Manual (butuh user, setelah implementasi):

11. Satu episode nyata dari Telegram melalui 8 gate sampai `final.mp4` (biaya kredit, dengan persetujuan).
12. Satu upload nyata 1 long + 3 short terjadwal, diverifikasi `videos.list`.

## 15. Urutan implementasi (detail di implementation plan)

1. `lib/paths.js` + penyesuaian `store.js` (tanpa perubahan perilaku).
2. Job store + `status.json` + `vidgen status/gate/new` (dry-run).
3. Executor stage: `candidates`, `script`, `vo`, `stills`, `clips`, `render`.
4. Integrasi `researcher` + validasi dossier.
5. `packages` + flow uploader (`schedule`, `upload`, verifikasi, kuota).
6. Profil `vidgen` + SOUL + skill `vidgen-telegram` + route topic + `.env` target.
7. Test suite §14 (1–10) hijau.
8. Uji manual 11–12 bersama user.

## 16. Risiko & batasan terbuka

| Risiko | Mitigasi |
|---|---|
| Chrome Flow harus login & tidak dipakai bersamaan | CLI preflight `flow_generate_episode.mjs --mode status`; satu job `clips` pada satu waktu (lock file `jobs/.clips.lock`) |
| Render HyperFrames bisa > 20 menit di PC ini | detached + notifikasi; test resume (kasus 10) |
| Kuota YouTube: 100 `videos.insert`/hari + 10.000 unit pool/hari, reset 08:00 WIB | guard §10.5 (hitung sendiri, tanggal PT), angka riil dicek di Cloud Console |
| Bot Telegram batas 50 MB video | preview 15 detik 480p, bukan `final.mp4` penuh |
| `thread_id` salah → pesan jatuh ke DM utama tanpa error | verifikasi target dengan `hermes send --list telegram` sebelum wiring & setelah restart gateway |
| Dua pipeline paralel (`productions/` vs `episodes/`) | alur baru hanya menyentuh `episodes/`; `productions/` tidak diubah |
| Klasifikasi klaim riset bisa berubah saat diteruskan ke script | `classification` disalin verbatim; test 7 |
