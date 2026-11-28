# VidGen Remote Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat CLI `vidgen` + profil Telegram `vidgen` sehingga satu episode Sains 60 Detik bisa diproduksi dan di-upload dari HP lewat 8 gate konfirmasi, tanpa dashboard hidup.

**Architecture:** CLI Node ESM (`scripts/vidgen.mjs`) adalah sumber kebenaran: state di `jobs/<slug>.json`, bukti eksekusi di `episodes/<slug>/status.json`, gate sebagai keputusan file. Profil Hermes `vidgen` hanya dispatcher/notifier per turn; stage panjang dijalankan detached dan melapor via `hermes send`. Modul murni dipisah per tanggung jawab supaya bisa diuji tanpa Flow/TTS/YouTube.

**Tech Stack:** Node v24 (ESM, `node:test`, `node:util.parseArgs`), `googleapis` + `dotenv` yang sudah ada, `python` untuk `tts_generate.py`, `npx hyperframes`, Hermes CLI (`hermes profile`, `hermes send`, `hermes config`).

**Spec:** `docs/superpowers/specs/2026-11-28-vidgen-remote-control-design.md`

## Global Constraints

- Tanpa dependency npm baru; hanya stdlib + paket yang sudah ada di `package.json`.
- Tidak menyentuh `productions/`, `pipeline.mjs`, `flow-mcp/`, atau cron `vidgen-auto`.
- Tidak ada endpoint HTTP baru; `dashboard/app/page.jsx` tidak berubah.
- Perilaku dashboard existing tidak boleh berubah — dibuktikan test di Task 1.
- Semua teks Telegram berbahasa Indonesia, data-only (tanpa narasi arsitektur).
- Upload tidak pernah `public`; selalu `private` + `publishAt`.
- Kredit Flow: `VIDGEN_CREDIT_PER_CLIP` default `3`, `VIDGEN_MAX_CREDITS_PER_EPISODE` default `60`; `stage clips` selalu mengirim `--max-credits`.
- Waktu jadwal yang diinput user = WIB (`+07:00`); tanggal kuota YouTube = Pacific Time.
- Batas kuota upload: 100 `videos.insert`/hari; pool 10.000 unit/hari dipakai `thumbnails.set` (50) dan `videos.list` (1).
- Setiap task diakhiri satu commit; pesan commit `feat(vidgen): ...` / `test(vidgen): ...` / `docs(vidgen): ...`.
- Perintah test konsisten: `node --test tests/vidgen/`.

## Review Focus

1. Input jadwal aneh (`5/12/2026`, `2026-12-05 9:0`, `25:00`, `2026-02-30`) → harus ditolak dengan pesan eksplisit, bukan digeser diam-diam.
2. `jobs/<slug>.json` korup/terpotong setelah crash → CLI menolak dan menyebut file, tidak menimpa state.
3. Paket dengan 1 short hilang atau 0 byte → `incomplete`, tidak pernah muncul di daftar siap upload.
4. Upload crash setelah `videos.insert` sebelum `recordUpload` → resume mendeteksi video yang sudah ada (judul + publishAt) dan tidak insert ulang.
5. Chrome Flow belum login / lock `clips` aktif → `clips` gagal dengan pesan actionable, gate tidak maju.

---

### Task 1: Resolusi path dari lokasi modul

**Files:**
- Create: `dashboard/lib/paths.js`
- Modify: `dashboard/lib/store.js:5-13`
- Test: `tests/vidgen/paths.test.mjs`

**Interfaces:**
- Consumes: —
- Produces: `DASHBOARD_ROOT: string`, `PROJECT_ROOT: string` dari `dashboard/lib/paths.js`; `store.js` tetap mengekspor `DASHBOARD_ROOT`, `PROJECT_ROOT`, `EPISODES_DIR`, `DATA_DIR` dengan nilai yang sama seperti sekarang.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/paths.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('store resolves PROJECT_ROOT from the module, not the cwd', async () => {
  const before = process.cwd();
  process.chdir(path.parse(before).root);
  try {
    const mod = await import(`../../dashboard/lib/store.js?cwd=${Date.now()}`);
    assert.equal(path.basename(mod.PROJECT_ROOT), 'ai-vid-gen');
    assert.equal(path.basename(mod.DASHBOARD_ROOT), 'dashboard');
    assert.equal(mod.EPISODES_DIR, path.join(mod.PROJECT_ROOT, 'episodes'));
    assert.ok(fs.existsSync(path.join(mod.PROJECT_ROOT, 'package.json')));
  } finally {
    process.chdir(before);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/paths.test.mjs`
Expected: FAIL — `path.basename(mod.PROJECT_ROOT)` adalah nama root drive, bukan `ai-vid-gen` (karena `process.cwd()`).

- [ ] **Step 3: Create `dashboard/lib/paths.js` and re-point `store.js`**

```js
// dashboard/lib/paths.js
import path from 'node:path';
export const DASHBOARD_ROOT = path.resolve(import.meta.dirname, '..');
export const PROJECT_ROOT = path.resolve(DASHBOARD_ROOT, '..');
```

Di `dashboard/lib/store.js`, hapus dua baris `export const DASHBOARD_ROOT = process.cwd();` dan `export const PROJECT_ROOT = path.resolve(DASHBOARD_ROOT, "..");`, ganti dengan `import { DASHBOARD_ROOT, PROJECT_ROOT } from "./paths.js";` dan re-export keduanya (`export { DASHBOARD_ROOT, PROJECT_ROOT };`). Baris `EPISODES_DIR`/`DATA_DIR` tidak berubah.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/paths.test.mjs`
Expected: PASS (1 test).

- [ ] **Step 5: Verify the dashboard still resolves its own paths**

Run: `cd dashboard && node -e "import('./lib/store.js').then(m=>console.log(m.PROJECT_ROOT, m.EPISODES_DIR))"`
Expected: mencetak `...\ai-vid-gen` dan `...\ai-vid-gen\episodes`.

- [ ] **Step 6: Commit**

```bash
git add dashboard/lib/paths.js dashboard/lib/store.js tests/vidgen/paths.test.mjs
git commit -m "refactor(paths): resolve dashboard roots from module location"
```

---

### Task 2: State job + penegakan gate

**Files:**
- Create: `lib/vidgen/state.mjs`
- Test: `tests/vidgen/state.test.mjs`

**Interfaces:**
- Consumes: `PROJECT_ROOT` (Task 1).
- Produces:
  - `STAGES = ['candidates','research','script','vo','stills','quote','clips','render']`
  - `GATES = ['pick','research','script','vo','stills','clips_quote','clips','final','upload']`
  - `STAGE_REQUIRES: Record<string, string[]>`
  - `jobPath(root: string, slug: string): string`
  - `loadJob(root, slug): {ok: true, job} | {ok: false, code: number, error: string}`
  - `saveJob(root, job): void` (tulis `*.tmp` lalu `fs.renameSync`)
  - `latestGate(job, gate): {decision: 'approve'|'reject', note: string|null, select: number|null, at: string} | null`
  - `canRunStage(job, stage): {ok: boolean, code: 0|2|3, missing: string[]}`
  - `applyGate(job, gate, {decision, note, select, at}): {job, stage}`
  - `newJob({slug, title, pillar}): job`

- [ ] **Step 1: Write the failing tests**

```js
// tests/vidgen/state.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newJob, saveJob, loadJob, canRunStage, applyGate, latestGate } from '../../lib/vidgen/state.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-state-'));

test('a fresh job cannot run research before the pick gate', () => {
  const job = newJob({ slug: 'ep02_x', title: 'X', pillar: 'tech' });
  assert.deepEqual(canRunStage(job, 'research'), { ok: false, code: 2, missing: ['pick'] });
});

test('approving pick unlocks research and selects a candidate', () => {
  const job = newJob({ slug: 'ep02_x', title: 'X', pillar: 'tech' });
  job.candidates = [{ n: 1, slug: 'a', title: 'A' }, { n: 2, slug: 'b', title: 'B' }];
  const { job: next, stage } = applyGate(job, 'pick', { decision: 'approve', select: 2, note: null, at: 'now' });
  assert.equal(stage, 'awaiting_research');
  assert.equal(next.selected.n, 2);
  assert.equal(canRunStage(next, 'research').ok, true);
});

test('clips needs both stills and clips_quote approval', () => {
  let { job } = applyGate(newJob({ slug: 's', title: 't', pillar: 'tech' }), 'stills', { decision: 'approve', note: null, select: null, at: 'now' });
  assert.deepEqual(canRunStage(job, 'clips').missing, ['clips_quote']);
});

test('a corrupt job file is reported, never overwritten', () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'jobs', 'bad.json'), '{"slug": "bad", "stage"');
  const res = loadJob(root, 'bad');
  assert.equal(res.ok, false);
  assert.equal(res.code, 3);
  assert.match(res.error, /jobs[\\/]bad\.json/);
  assert.equal(fs.readFileSync(path.join(root, 'jobs', 'bad.json'), 'utf8'), '{"slug": "bad", "stage"');
});

test('saveJob round-trips and reject resets the awaiting stage', () => {
  const root = tmp();
  const job = newJob({ slug: 's', title: 't', pillar: 'tech' });
  saveJob(root, job);
  const loaded = loadJob(root, 's');
  assert.equal(loaded.job.stage, 'awaiting_pick');
  const rejected = applyGate(loaded.job, 'script', { decision: 'reject', note: 'revisi: hook lemah', select: null, at: 'now' });
  assert.equal(rejected.stage, 'awaiting_script');
  assert.equal(latestGate(rejected.job, 'script').note, 'revisi: hook lemah');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/vidgen/state.test.mjs`
Expected: FAIL — `Cannot find module .../lib/vidgen/state.mjs`.

- [ ] **Step 3: Implement `lib/vidgen/state.mjs`**

`STAGE_REQUIRES = { research: ['pick'], script: ['research'], vo: ['script'], stills: ['vo'], quote: ['stills'], clips: ['stills','clips_quote'], render: ['clips'], upload: ['final','upload'] }`. Pemetaan stage → status tunggu: `candidates→awaiting_pick`, `research→awaiting_research`, `script→awaiting_script`, `vo→awaiting_vo`, `stills→awaiting_stills`, `quote→awaiting_clips_quote`, `clips→awaiting_clips`, `render→awaiting_final`; `final` approve → `package_ready`. `canRunStage` mengembalikan `missing` = gate yang belum `approve` (keputusan **terakhir** per gate yang dipakai). `applyGate` menolak `select` di luar `job.candidates.length` dengan `code: 3`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/state.test.mjs`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/state.mjs tests/vidgen/state.test.mjs
git commit -m "feat(vidgen): add job state store with gate enforcement"
```

---

### Task 3: Parsing jadwal WIB + guard kuota YouTube

**Files:**
- Create: `lib/vidgen/schedule.mjs`, `lib/vidgen/quota.mjs`
- Test: `tests/vidgen/schedule.test.mjs`, `tests/vidgen/quota.test.mjs`

**Interfaces:**
- Consumes: —
- Produces:
  - `parseWibLocal(input: string): {ok: true, iso: string} | {ok: false, error: string}`
  - `ptDateKey(now?: Date): string` (`YYYY-MM-DD`, zona Pacific)
  - `loadQuota(root, now?): {date: string, inserts: number, units: number}`
  - `planUploads(videos: {kind: 'long'|'short'}[]): {inserts: number, units: number}`
  - `canUpload(quota, plan): {ok: boolean, reason?: string}`
  - `recordUploadCost(root, plan, now?): {date, inserts, units}`

- [ ] **Step 1: Write the failing tests**

```js
// tests/vidgen/schedule.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWibLocal, ptDateKey } from '../../lib/vidgen/schedule.mjs';

test('naive local time is read as WIB', () => {
  assert.deepEqual(parseWibLocal('2026-12-05 19:00'), { ok: true, iso: '2026-12-05T19:00:00+07:00' });
  assert.deepEqual(parseWibLocal('2026-12-05T09:30'), { ok: true, iso: '2026-12-05T09:30:00+07:00' });
});

test('ISO with an explicit offset is preserved', () => {
  assert.deepEqual(parseWibLocal('2026-12-05T12:00:00Z'), { ok: true, iso: '2026-12-05T12:00:00.000Z' });
});

test('ambiguous or impossible input is rejected with an explicit error', () => {
  for (const bad of ['5/12/2026', '2026-12-05 9:0', '2026-12-05 25:00', '2026-02-30 10:00', 'besok sore']) {
    const res = parseWibLocal(bad);
    assert.equal(res.ok, false, bad);
    assert.match(res.error, /format/i, bad);
  }
});

test('quota day key follows Pacific Time, not WIB', () => {
  // 2026-11-28 02:00 WIB == 2026-11-27 19:00 PT
  assert.equal(ptDateKey(new Date('2026-11-28T02:00:00+07:00')), '2026-11-27');
  assert.equal(ptDateKey(new Date('2026-11-28T20:00:00+07:00')), '2026-11-28');
});
```

```js
// tests/vidgen/quota.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadQuota, planUploads, canUpload, recordUploadCost } from '../../lib/vidgen/quota.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-quota-'));
const now = new Date('2026-12-05T10:00:00+07:00');

test('a full package costs 4 inserts and 200 units', () => {
  assert.deepEqual(planUploads([{ kind: 'long' }, { kind: 'short' }, { kind: 'short' }, { kind: 'short' }]),
    { inserts: 4, units: 200 });
});

test('the 97th upload of the day is refused', () => {
  const quota = { date: '2026-12-05', inserts: 97, units: 1000 };
  assert.equal(canUpload(quota, { inserts: 4, units: 200 }).ok, false);
});

test('cost is accumulated and the counter resets on a new PT day', () => {
  const root = tmp();
  const after = recordUploadCost(root, { inserts: 4, units: 200 }, now);
  assert.deepEqual(after, { date: '2026-12-05', inserts: 4, units: 200 });
  assert.deepEqual(loadQuota(root, new Date('2026-12-05T23:00:00+07:00')), { date: '2026-12-05', inserts: 4, units: 200 });
  assert.deepEqual(loadQuota(root, new Date('2026-12-07T10:00:00+07:00')), { date: '2026-12-06', inserts: 0, units: 0 });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/vidgen/schedule.test.mjs tests/vidgen/quota.test.mjs`
Expected: FAIL — module belum ada.

- [ ] **Step 3: Implement both modules**

`parseWibLocal`: terima `/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/` (tanpa offset) → tempel `+07:00`; terima string yang `new Date(x)` valid **dan** mengandung `Z`/`±HH:MM` → pakai `toISOString()`. Selain itu → `{ok:false, error:'Format jadwal harus YYYY-MM-DD HH:mm (WIB) atau ISO dengan offset.'}`. Tanggal mustahil (`2026-02-30`) menghasilkan komponen bulan berbeda → deteksi dengan membandingkan balik komponen dan tolak. `ptDateKey` memakai `Intl.DateTimeFormat('en-CA', {timeZone:'America/Los_Angeles'})`.

`planUploads`: `inserts = videos.length`; `units = 50 × jumlah kind==='long' + 1 × videos.length`. `canUpload`: tolak bila `inserts+plan.inserts > 100` (reason `bucket videos.insert`), atau `units+plan.units > 9500` (reason `pool unit harian`). `loadQuota` membaca `jobs/upload-quota.json`, reset bila `date !== ptDateKey(now)`, file hilang → `{date: ptDateKey(now), inserts:0, units:0}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/schedule.test.mjs tests/vidgen/quota.test.mjs`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/schedule.mjs lib/vidgen/quota.mjs tests/vidgen/schedule.test.mjs tests/vidgen/quota.test.mjs
git commit -m "feat(vidgen): add WIB schedule parsing and YouTube upload quota guard"
```

---

### Task 4: Klasifikasi paket siap upload

**Files:**
- Create: `lib/vidgen/packages.mjs`
- Test: `tests/vidgen/packages.test.mjs`

**Interfaces:**
- Consumes: `listEpisodes()` dari `dashboard/lib/store.js` (bentuk return: `{id, episode, deliverables:{long, shorts}}`).
- Produces:
  - `classifyPackage(ep, exists?: (p: string) => boolean, now?: Date): 'ready'|'scheduled'|'published'|'incomplete'`
  - `listPackages(root: string, opts?: {now?: Date, episodes?: object[]}): {ready: PackageRef[], counts: {ready:number, scheduled:number, published:number, incomplete:number}}`
  - `PackageRef = {n: number, slug: string, title: string, long: object, shorts: object[]}`

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/packages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPackage, listPackages } from '../../lib/vidgen/packages.mjs';

const now = new Date('2026-12-05T10:00:00+07:00');
const allExist = () => true;

const make = ({ longFile = 'output/a.mp4', shorts = 3, record = null, publishAt = null }) => ({
  id: 'ep02_x', episode: { title: 'X' },
  deliverables: {
    long: { videoFile: longFile, videoSize: longFile ? 1000 : 0, uploadRecord: record, publishAt, uploadDate: publishAt, status: record ? 'scheduled' : 'not_uploaded' },
    shorts: Array.from({ length: shorts }, (_, i) => ({ moduleId: `m${i}`, videoFile: `output/s${i}.mp4`, videoSize: 1000, uploadRecord: null })),
  },
});

test('a rendered package with no upload records is ready', () => {
  assert.equal(classifyPackage(make({}), allExist, now), 'ready');
});

test('a missing or zero-byte short makes the package incomplete, never ready', () => {
  assert.equal(classifyPackage(make({ shorts: 2 }), allExist, now), 'incomplete');
  const zero = make({});
  zero.deliverables.shorts[1].videoSize = 0;
  assert.equal(classifyPackage(zero, allExist, now), 'incomplete');
});

test('scheduled vs published follows publishAt', () => {
  assert.equal(classifyPackage(make({ record: { videoId: 'v' }, publishAt: '2026-12-09T12:00:00Z' }), allExist, now), 'scheduled');
  assert.equal(classifyPackage(make({ record: { videoId: 'v' }, publishAt: '2026-12-01T12:00:00Z' }), allExist, now), 'published');
});

test('listPackages numbers only the ready ones and counts the rest', () => {
  const eps = [make({}), make({ record: { videoId: 'v' }, publishAt: '2026-12-09T12:00:00Z' }), make({ longFile: null })];
  const out = listPackages('/root', { now, episodes: eps });
  assert.equal(out.ready.length, 1);
  assert.equal(out.ready[0].n, 1);
  assert.deepEqual(out.counts, { ready: 1, scheduled: 1, published: 0, incomplete: 1 });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/packages.test.mjs`
Expected: FAIL — module belum ada.

- [ ] **Step 3: Implement `lib/vidgen/packages.mjs`**

Aturan `classifyPackage`: `ready` hanya bila `deliverables.long.videoFile` truthy, `videoSize > 0`, `uploadRecord == null`, jumlah `shorts === 3`, dan setiap short punya `videoFile` truthy + `videoSize > 0`; `exists()` dipakai bila diberikan. `listPackages(root, opts)` memakai `opts.episodes ?? scanEpisodes(root)`, di mana `scanEpisodes(root)` membaca `root/episodes/*/episode.json` + `output/` + `youtube_uploads.json` sendiri (root-aware; **tidak** memakai `store.getEpisode()` yang terikat `PROJECT_ROOT`, supaya bisa diuji dengan direktori temporer).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/vidgen/packages.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/packages.mjs tests/vidgen/packages.test.mjs
git commit -m "feat(vidgen): classify upload-ready video packages"
```

---

### Task 5: Validasi dossier riset + ringkasan untuk prompt script

**Files:**
- Create: `lib/vidgen/research.mjs`
- Test: `tests/vidgen/research.test.mjs`

**Interfaces:**
- Consumes: —
- Produces:
  - `validateDossier(dossier): {ok: boolean, errors: string[]}`
  - `buildResearchBrief({slug, title, myths, question, outputPath}): string`
  - `summarizeForScript(dossier): string`

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/research.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDossier, summarizeForScript } from '../../lib/vidgen/research.mjs';

const src = (n) => ({ title: `S${n}`, url: `https://example.org/${n}`, publisher: 'Journal', accessedAt: '2026-11-28' });

test('fewer than 3 sources is rejected', () => {
  const res = validateDossier({ claims: [{ claim: 'a', classification: 'verified', sources: [src(1), src(2)] }], sources: [src(1), src(2)] });
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /minimal 3 sumber/i);
});

test('a verified claim backed by a single source is rejected', () => {
  const res = validateDossier({ claims: [{ claim: 'a', classification: 'verified', sources: [src(1)] }], sources: [src(1), src(2), src(3)] });
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /2 sumber independen/i);
});

test('a valid dossier passes and keeps classification verbatim', () => {
  const dossier = { claims: [{ claim: 'kopi tidak menyebabkan dehidrasi', classification: 'contested', sources: [src(1), src(2)] }, { claim: 'b', classification: 'verified', sources: [src(2), src(3)] }], sources: [src(1), src(2), src(3)] };
  assert.equal(validateDossier(dossier).ok, true);
  assert.match(summarizeForScript(dossier), /contested/);
  assert.match(summarizeForScript(dossier), /https:\/\/example\.org\/1/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/research.test.mjs`
Expected: FAIL — module belum ada.

- [ ] **Step 3: Implement `lib/vidgen/research.mjs`**

`validateDossier` butuh `sources.length >= 3`, setiap klaim `classification` ∈ {`verified`,`contested`,`uncertain`}, klaim `verified` dengan `<2` sumber → error `"klaim verified butuh 2 sumber independen"`. `summarizeForScript` mengembalikan teks: per klaim `- [classification] claim (sumber: url, url)`, plus baris `RISIKO: ...` dan larangan eksplisit: `"Jangan menambah angka, nama, atau tanggal yang tidak ada di daftar ini."`. `buildResearchBrief` mengembalikan instruksi lengkap untuk `hermes -p researcher` termasuk skema JSON §6.2 spec dan `outputPath` absolut.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/vidgen/research.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/research.mjs tests/vidgen/research.test.mjs
git commit -m "feat(vidgen): validate research dossiers and build script briefs"
```

---

### Task 6: Dossier masuk ke prompt script (perubahan aditif pada kode existing)

**Files:**
- Modify: `dashboard/lib/ai.js` (`generateEpisodeScript` signature + prompt)
- Modify: `dashboard/app/api/ai/script/route.js:38-52`
- Test: `tests/vidgen/script-prompt.test.mjs`

**Interfaces:**
- Consumes: `summarizeForScript` (Task 5).
- Produces: `generateEpisodeScript({id, title, angle, myths, research?: string, instruction?: string})` — tanpa `research`/`instruction`, prompt identik dengan sekarang.

- [ ] **Step 1: Write the failing test**

Uji prompt tanpa memanggil jaringan: ekspor helper murni baru `buildEpisodeScriptPrompt({id, title, angle, myths, research, instruction})` dari `lib/ai.js`, dan `generateEpisodeScript` memakainya.

```js
// tests/vidgen/script-prompt.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEpisodeScriptPrompt } from '../../dashboard/lib/ai.js';

const base = { id: 'ep02_x', title: 'Kopi', angle: 'angle', myths: ['m1', 'm2', 'm3'] };

test('without research or instruction the prompt is the legacy prompt', () => {
  assert.equal(buildEpisodeScriptPrompt(base), buildEpisodeScriptPrompt({ ...base, research: undefined, instruction: undefined }));
  assert.doesNotMatch(buildEpisodeScriptPrompt(base), /DOSSIER RISET/);
});

test('research and revision instruction are injected and forbid invented facts', () => {
  const prompt = buildEpisodeScriptPrompt({ ...base, research: '- [contested] kopi (sumber: https://a)', instruction: 'hook mod2 terlalu lebay' });
  assert.match(prompt, /DOSSIER RISET/);
  assert.match(prompt, /Jangan menambah angka/);
  assert.match(prompt, /hook mod2 terlalu lebay/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/script-prompt.test.mjs`
Expected: FAIL — `buildEpisodeScriptPrompt` bukan ekspor.

- [ ] **Step 3: Implement the refactor**

Pindahkan body prompt `generateEpisodeScript` ke `export function buildEpisodeScriptPrompt({id, title, angle, myths = [], research = '', instruction = ''})`, dengan dua blok kondisional: `\n\nDOSSIER RISET (WAJIB dipatuhi):\n${research}` dan `\n\nINSTRUKSI REVISI DARI USER (prioritaskan):\n${instruction}`, plus kalimat larangan mengarang fakta hanya saat `research` terisi. `generateEpisodeScript` menjadi `generateJson(buildEpisodeScriptPrompt(args), '...')` dengan system prompt yang sama persis.

Di route: `const research = body.researchRef ? summarizeForScript(JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, body.researchRef), 'utf8'))) : '';` lalu teruskan `research` dan `body.instruction` ke `generateEpisodeScript`.

- [ ] **Step 4: Run tests and the dashboard build**

Run: `node --test tests/vidgen/script-prompt.test.mjs`
Expected: PASS (2 tests).
Run: `cd dashboard && npx next build` 
Expected: build sukses tanpa error baru.

- [ ] **Step 5: Commit**

```bash
git add dashboard/lib/ai.js "dashboard/app/api/ai/script/route.js" tests/vidgen/script-prompt.test.mjs
git commit -m "feat(script): inject research dossier and revision instruction into script prompt"
```

---

### Task 7: Eksekutor stage + `status.json`

**Files:**
- Create: `lib/vidgen/exec.mjs`
- Test: `tests/vidgen/exec.test.mjs`

**Interfaces:**
- Consumes: `PROJECT_ROOT` (Task 1), `jobPath` (Task 2).
- Produces:
  - `appendRun(root, slug, entry: {stage, startedAt, finishedAt, exitCode, pid?, logPath?, summary?}): void`
  - `lastRun(root, slug, stage): entry | null`
  - `artifactExists(root, slug, stage): boolean`
  - `stageComplete(root, slug, stage): boolean` (`lastRun.exitCode === 0 && artifactExists`)
  - `logPathFor(root, slug, stage): string`

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/exec.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendRun, stageComplete, artifactExists, logPathFor } from '../../lib/vidgen/exec.mjs';

const root = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-exec-'));

test('a stage is complete only after an exit-0 run and an existing artifact', () => {
  const r = root();
  fs.mkdirSync(path.join(r, 'episodes', 's', 'output'), { recursive: true });
  appendRun(r, 's', { stage: 'render', startedAt: 'a', finishedAt: 'b', exitCode: 0 });
  assert.equal(artifactExists(r, 's', 'render'), false);
  fs.writeFileSync(path.join(r, 'episodes', 's', 'output', 'ep01_long_16x9.mp4'), 'x');
  fs.writeFileSync(path.join(r, 'episodes', 's', 'output', 'ep01_short_m1_9x16.mp4'), 'x');
  fs.writeFileSync(path.join(r, 'episodes', 's', 'output', 'ep01_short_m2_9x16.mp4'), 'x');
  fs.writeFileSync(path.join(r, 'episodes', 's', 'output', 'ep01_short_m3_9x16.mp4'), 'x');
  assert.equal(artifactExists(r, 's', 'render'), true);
  assert.equal(stageComplete(r, 's', 'render'), true);
});

test('a failed run is recorded and keeps the stage incomplete', () => {
  const r = root();
  appendRun(r, 's', { stage: 'clips', startedAt: 'a', finishedAt: 'b', exitCode: 4, summary: 'flow not logged in' });
  assert.equal(stageComplete(r, 's', 'clips'), false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(r, 'episodes', 's', 'status.json'), 'utf8')).runs.at(-1).exitCode, 4);
});

test('log paths are per slug and stage', () => {
  assert.match(logPathFor('/r', 'ep02_x', 'clips'), /jobs[\\/]logs[\\/]ep02_x[\\/]clips\.log$/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/exec.test.mjs`
Expected: FAIL — module belum ada.

- [ ] **Step 3: Implement `lib/vidgen/exec.mjs`**

`artifactExists` per stage: `research` → `jobs/<slug>.research.json`; `script` → `episodes/<slug>/episode.json`; `vo` → `episodes/<slug>/audio/words.json`; `stills` → ada ≥1 file `assets/stills/*.{png,jpg,jpeg,webp}`; `clips` → ada ≥1 `assets/clips/*.{mp4,mov,webm}`; `render` → **empat** file: satu `*_long_16x9.mp4` dan tiga `*_short_*_9x16.mp4` di `output/`; `candidates`/`quote` → `true`. `appendRun` menulis/menambah `{slug, runs:[...]}` di `episodes/<slug>/status.json` (buat folder bila perlu).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/vidgen/exec.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/exec.mjs tests/vidgen/exec.test.mjs
git commit -m "feat(vidgen): record stage runs and verify artifacts"
```

---

### Task 8: Format pesan gate (Bahasa Indonesia, data-only)

**Files:**
- Create: `lib/vidgen/messages.mjs`
- Test: `tests/vidgen/messages.test.mjs`

**Interfaces:**
- Consumes: job shape (Task 2), `PackageRef[]` (Task 4), `planUploads` hasil (Task 3).
- Produces: `formatCandidates(job)`, `formatGate(job, gate, extra?)`, `formatStatus(out)`, `formatPackages(list)`, `formatUploadSummary(job, plan, quota)` — semuanya `string`.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/messages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCandidates, formatGate, formatUploadSummary } from '../../lib/vidgen/messages.mjs';

const job = {
  slug: 'ep02_kopi', title: 'Kopi', stage: 'awaiting_pick',
  candidates: [{ n: 1, title: 'Kopi pagi bikin ngantuk?', pillar: 'health', myths: ['a', 'b', 'c'] }],
  creditQuote: null, upload: null,
};

test('candidate list is numbered and ends with the three actions', () => {
  const txt = formatCandidates(job);
  assert.match(txt, /1\. Kopi pagi bikin ngantuk\?/);
  assert.match(txt, /revisi:/);
});

test('the clips quote gate always shows credits and balance', () => {
  const txt = formatGate({ ...job, stage: 'awaiting_clips_quote', creditQuote: { clips: 5, credits: 15, balanceBefore: 42 } }, 'clips_quote');
  assert.match(txt, /15/);
  assert.match(txt, /42/);
  assert.match(txt, /Lanjut/);
});

test('upload summary lists every video with its WIB and ISO schedule', () => {
  const txt = formatUploadSummary(
    { ...job, upload: { schedules: { long: '2026-12-05T19:00:00+07:00', m1: '2026-12-06T19:00:00+07:00', m2: '2026-12-07T19:00:00+07:00', m3: '2026-12-08T19:00:00+07:00' } } },
    { inserts: 4, units: 200 },
    { date: '2026-12-05', inserts: 0, units: 0 }
  );
  assert.match(txt, /2026-12-05 19:00 WIB/);
  assert.match(txt, /private → publishAt/);
  assert.match(txt, /4 insert/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/messages.test.mjs`
Expected: FAIL — module belum ada.

- [ ] **Step 3: Implement `lib/vidgen/messages.mjs`**

Pakai template spec §11.3. Setiap gate WAJIB memuat: judul/slug, artifact ringkas, dan tiga aksi (`lanjut`, `revisi: ...`, `batal`). `formatUploadSummary` mengubah ISO `+07:00` ke `YYYY-MM-DD HH:mm WIB` (potong string, tanpa konversi zona), menyebut thumbnail long-form ada/tidak, `privacy: private → publishAt`, `N insert`, `sisa kuota hari ini`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/vidgen/messages.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/vidgen/messages.mjs tests/vidgen/messages.test.mjs
git commit -m "feat(vidgen): render gate messages for Telegram"
```

---

### Task 9: CLI inti — `new`, `status`, `gate`, `quote`, `resume`

**Files:**
- Create: `scripts/vidgen.mjs`
- Modify: `package.json` (script `"vidgen": "node scripts/vidgen.mjs"`), `.gitignore` (`jobs/`), `.env.example` (`VIDGEN_CREDIT_PER_CLIP=3`, `VIDGEN_MAX_CREDITS_PER_EPISODE=60`, `VIDGEN_RESEARCH_TIMEOUT_MS=600000`, `VIDGEN_TELEGRAM_TARGET=`)
- Test: `tests/vidgen/cli-core.test.mjs`

**Interfaces:**
- Consumes: `state.mjs`, `messages.mjs`, `exec.mjs`, `schedule.mjs`, `quota.mjs`.
- Produces: CLI yang mencetak satu objek JSON ke stdout dan keluar dengan kode §7 spec. `runCli(argv: string[], root: string): Promise<{code: number, out: object}>` diekspor untuk test.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/cli-core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../../scripts/vidgen.mjs';

const fixture = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-cli-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'episodes'), { recursive: true });
  return root;
};

test('gate approve returns exit 0 and reports the next stage', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi pagi', '--pillar', 'health', '--slug', 'ep02_kopi', '--dry-run'], root);
  const a = await runCli(['gate', 'ep02_kopi', 'pick', '--approve', '--select', '1'], root);
  assert.equal(a.code, 0);
  assert.equal(a.out.stage, 'awaiting_research');
});

test('applying a gate that does not exist returns exit 3', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  const res = await runCli(['gate', 'ep02_kopi', 'nope', '--approve'], root);
  assert.equal(res.code, 3);
});

test('status on an unknown slug returns exit 3 and names the job file', async () => {
  const res = await runCli(['status', 'ep99_missing'], fixture());
  assert.equal(res.code, 3);
  assert.match(res.out.error, /ep99_missing/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/cli-core.test.mjs`
Expected: FAIL — `scripts/vidgen.mjs` belum ada.

- [ ] **Step 3: Implement the CLI core**

`node:util.parseArgs` dengan `options` untuk semua flag di spec §7 (`--title`, `--pillar`, `--hint`, `--slug`, `--select`, `--note`, `--instruction`, `--file`, `--force`, `--max-credits`, `--dry-run`, `--clips`, `--approve`, `--reject`, `--long`, `--mod1`, `--mod2`, `--mod3`) dan `allowPositionals: true`. Routing subcommand → fungsi handler kecil di file yang sama. `new --dry-run` mengisi `job.candidates` dengan satu kandidat sintetis `{n:1, title: <--title>, pillar: <--pillar>, myths:['(dry-run)'], slug: <--slug>}` — **tanpa** memanggil provider AI. `quote` (dry-run) menulis `creditQuote = {clips: <--clips ?? jumlah beat veo_video di episode.json ?? 5>, credits: clips*3, balanceBefore: null}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/cli-core.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Verify exit codes from a shell**

Run: `node scripts/vidgen.mjs status ep99_missing; echo "exit=$?"`
Expected: JSON error + `exit=3`.

- [ ] **Step 6: Commit**

```bash
git add scripts/vidgen.mjs package.json .gitignore tests/vidgen/cli-core.test.mjs
git commit -m "feat(vidgen): add CLI core commands"
```

---

### Task 10: CLI stage execution (termasuk detached + notifikasi)

**Files:**
- Modify: `scripts/vidgen.mjs` (handler `stage`, `resume`)
- Create: `lib/vidgen/notify.mjs`
- Test: `tests/vidgen/cli-stage.test.mjs`

**Interfaces:**
- Consumes: `canRunStage`, `stageComplete`, `appendRun`, `logPathFor`, `buildResearchBrief` (Task 5), `runStage` (baru).
- Produces: `runStage(root, slug, stage, opts): Promise<{code: number, entry: object}>` yang men-spawn perintah nyata (kecuali `opts.dryRun`), dan `notify(text, target?)` yang memanggil `hermes send -t <VIDGEN_TELEGRAM_TARGET>` (no-op bila env kosong).

- [ ] **Step 1: Write the failing tests**

```js
// tests/vidgen/cli-stage.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../../scripts/vidgen.mjs';

const fixture = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-stage-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'episodes', 'ep02_kopi', 'output'), { recursive: true });
  return root;
};

test('stage is refused with exit 2 while its gate is missing', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  const res = await runCli(['stage', 'ep02_kopi', 'research', '--dry-run'], root);
  assert.equal(res.code, 2);
  assert.deepEqual(res.out.missing, ['pick']);
});

test('a dry-run stage writes status.json and moves to the next gate', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'pick', '--approve', '--select', '1'], root);
  const res = await runCli(['stage', 'ep02_kopi', 'research', '--dry-run'], root);
  assert.equal(res.code, 0);
  assert.equal(res.out.stage, 'awaiting_research');
  const status = JSON.parse(fs.readFileSync(path.join(root, 'episodes', 'ep02_kopi', 'status.json'), 'utf8'));
  assert.equal(status.runs[0].stage, 'research');
  assert.equal(status.runs[0].exitCode, 0);
});

test('resume refuses when the gate is not approved', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  const res = await runCli(['resume', 'ep02_kopi', '--dry-run'], root);
  assert.equal(res.code, 2);
});

test('a failing stage is recorded with exit 4, the gate does not advance, and two failures block the job', async () => {
  const root = fixture();
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'pick', '--approve', '--select', '1'], root);
  await runCli(['gate', 'ep02_kopi', 'research', '--approve'], root);
  await runCli(['gate', 'ep02_kopi', 'script', '--approve'], root);
  await runCli(['gate', 'ep02_kopi', 'vo', '--approve'], root);
  await runCli(['gate', 'ep02_kopi', 'stills', '--approve'], root);
  await runCli(['gate', 'ep02_kopi', 'clips_quote', '--approve'], root);

  const fail = await runCli(['stage', 'ep02_kopi', 'clips', '--dry-run', '--simulate-exit', '4'], root);
  assert.equal(fail.code, 4);
  const job1 = JSON.parse(fs.readFileSync(path.join(root, 'jobs', 'ep02_kopi.json'), 'utf8'));
  assert.equal(job1.stage, 'awaiting_clips');
  assert.equal(job1.failures.clips, 1);

  const again = await runCli(['stage', 'ep02_kopi', 'clips', '--dry-run', '--simulate-exit', '4'], root);
  assert.equal(again.code, 4);
  const job2 = JSON.parse(fs.readFileSync(path.join(root, 'jobs', 'ep02_kopi.json'), 'utf8'));
  assert.equal(job2.failures.clips, 2);
  assert.equal(job2.stage, 'blocked');
});

test('a second clips run is refused while the lock file is held', async () => {
  const root = fixture();
  fs.writeFileSync(path.join(root, 'jobs', '.clips.lock'), JSON.stringify({ pid: 999999, slug: 'other' }));
  const res = await runCli(['stage', 'ep02_kopi', 'clips', '--dry-run'], root);
  assert.equal(res.code, 2);
  assert.match(res.out.error, /lock|sedang dipakai/i);
});
```

`--simulate-exit <n>` adalah flag khusus test/dry-run pada `stage`: memaksa exit code executor tanpa menjalankan perintah nyata.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/vidgen/cli-stage.test.mjs`
Expected: FAIL — `stage` belum diimplementasi.

- [ ] **Step 3: Implement `stage`/`resume` + `runStage`**

Perintah per stage (cwd `PROJECT_ROOT`): `vo` → `python scripts/tts_generate.py episodes/<slug> --tier ${tier||'free'}`; `stills` → `node scripts/flow_generate_episode.mjs episodes/<slug> --mode stills`; `clips` → `node scripts/flow_generate_episode.mjs episodes/<slug> --mode clips --max-credits <N>` (N = `min(stageFlag ?? 25, VIDGEN_MAX_CREDITS_PER_EPISODE)`); `render` → `node engine/compiler/build_episode.mjs episodes/<slug>` lalu `npx hyperframes render --composition episodes/<slug>/build/long_16x9.html --output episodes/<slug>/output/<prefix>_long_16x9.mp4` dan untuk tiap modul `short_<modId>_9x16`. `script` → impor `generateEpisodeScript` (in-process) dengan `research` dari dossier bila ada. `research` → spawn `hermes -p researcher chat -q "<brief>"` dan poll file hingga `VIDGEN_RESEARCH_TIMEOUT_MS` (default 600000); bila timeout/JSON invalid → satu retry dengan brief sama, lalu gagal. Semua output child ditulis ke `logPathFor`.

Kegagalan: child non-zero → entri `status.json` `exitCode:4`, `job.failures[stage] += 1`; bila `failures[stage] >= 2` → `job.stage = 'blocked'` dan `notify` mengirim penyebab + log path. Gate tetap tidak maju.

Lock `clips`: sebelum menjalankan `clips`, buat `jobs/.clips.lock` (`{pid, slug}`) dengan `wx`; bila sudah ada dan `pid` masih hidup → exit 2 dengan pesan "Flow sedang dipakai job <slug>"; lock dihapus di `finally`.

`--detach` men-spawn `node scripts/vidgen.mjs stage <slug> <stage>` dengan `stdio: ['ignore', fd, fd]`, `detached: true`, `windowsHide: true`, lalu CLI induk mencetak `{ok:true, detached:true}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/cli-stage.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/vidgen.mjs lib/vidgen/notify.mjs tests/vidgen/cli-stage.test.mjs
git commit -m "feat(vidgen): execute production stages with gates and detached runs"
```

---

### Task 11: Upload YouTube — factory + verifikasi read-back

**Files:**
- Modify: `dashboard/lib/youtube.js` (`uploadDeliverableToYoutube` param `youtubeFactory`, tambah `verifyUpload`)
- Test: `tests/vidgen/youtube-verify.test.mjs`

**Interfaces:**
- Consumes: —
- Produces: `uploadDeliverableToYoutube({..., youtubeFactory?: (opts) => YoutubeClient})`, `verifyUpload(client, videoId, {title, publishAt}): {ok: boolean, checks: object}`.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/youtube-verify.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyUpload } from '../../dashboard/lib/youtube.js';

const client = (status, snippetTitle = 'Judul') => ({
  videos: { list: async () => ({ data: { items: [{ id: 'v1', snippet: { title: snippetTitle }, status }] } }) },
});

test('matching publishAt and private status verify as ok', async () => {
  const res = await verifyUpload(client({ privacyStatus: 'private', publishAt: '2026-12-05T12:00:00.000Z' }), 'v1', { title: 'Judul', publishAt: '2026-12-05T12:00:00.000Z' });
  assert.equal(res.ok, true);
});

test('a publishAt drift beyond 60 seconds or a public video fails verification', async () => {
  const drift = await verifyUpload(client({ privacyStatus: 'private', publishAt: '2026-12-05T12:05:00.000Z' }), 'v1', { title: 'Judul', publishAt: '2026-12-05T12:00:00.000Z' });
  assert.equal(drift.ok, false);
  const isPublic = await verifyUpload(client({ privacyStatus: 'public', publishAt: null }), 'v1', { title: 'Judul', publishAt: '2026-12-05T12:00:00.000Z' });
  assert.equal(isPublic.ok, false);
  const wrongTitle = await verifyUpload(client({ privacyStatus: 'private', publishAt: '2026-12-05T12:00:00.000Z' }, 'Lain'), 'v1', { title: 'Judul', publishAt: '2026-12-05T12:00:00.000Z' });
  assert.equal(wrongTitle.ok, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/youtube-verify.test.mjs`
Expected: FAIL — `verifyUpload` bukan ekspor.

- [ ] **Step 3: Implement**

`uploadDeliverableToYoutube` memakai `const youtube = (youtubeFactory ?? google.youtube)({ version:'v3', auth: oauth2Client })` (satu baris berubah, default identik). `verifyUpload(client, videoId, expected)` memanggil `client.videos.list({part:['id','snippet','status'], id:[videoId]})`; `ok` hanya bila title sama persis, `privacyStatus === 'private'`, dan selisih `publishAt` ≤ 60.000 ms.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/vidgen/youtube-verify.test.mjs`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add dashboard/lib/youtube.js tests/vidgen/youtube-verify.test.mjs
git commit -m "feat(youtube): verify scheduled uploads and allow client injection"
```

---

### Task 12: CLI uploader — `packages`, `schedule`, `upload`

**Files:**
- Modify: `scripts/vidgen.mjs` (tiga handler baru)
- Create: `lib/vidgen/uploader.mjs`
- Test: `tests/vidgen/cli-uploader.test.mjs`

**Interfaces:**
- Consumes: `listPackages`, `parseWibLocal`, `loadQuota`, `planUploads`, `canUpload`, `recordUploadCost`, `recordUpload` + `uploadDeliverableToYoutube` + `verifyUpload`.
- Produces: `uploadPackage(root, slug, {dryRun, youtubeFactory, now}): Promise<{code, out}>`; CLI `schedule` menulis `job.upload.schedules` dan `upload` menolak tanpa gate `upload`.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/cli-uploader.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../../scripts/vidgen.mjs';

test('upload without the upload gate exits 2 and touches nothing', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-up-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'episodes', 'ep02_kopi', 'output'), { recursive: true });
  fs.writeFileSync(path.join(root, 'jobs', 'ep02_kopi.json'), JSON.stringify({
    slug: 'ep02_kopi', title: 'Kopi', stage: 'package_ready', candidates: [], gates: [], failures: {},
    upload: { schedules: { long: '2026-12-05T19:00:00+07:00' } },
  }));
  const res = await runCli(['upload', 'ep02_kopi', '--dry-run'], root);
  assert.equal(res.code, 2);
  assert.equal(fs.existsSync(path.join(root, 'jobs', 'upload-quota.json')), false);
});

test('schedule rejects a date in the past and keeps no schedule', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-up-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'jobs', 'ep02_kopi.json'), JSON.stringify({
    slug: 'ep02_kopi', title: 'Kopi', stage: 'package_ready', candidates: [], gates: [], failures: {}, upload: null,
  }));
  const res = await runCli(['schedule', 'ep02_kopi', '--long', '2020-01-01 10:00', '--mod1', '2026-12-06 10:00', '--mod2', '2026-12-07 10:00', '--mod3', '2026-12-08 10:00'], root);
  assert.equal(res.code, 3);
  assert.match(res.out.error, /lewat|masa depan/i);
});

const episodeFixture = (root) => {
  const dir = path.join(root, 'episodes', 'ep02_kopi');
  fs.mkdirSync(path.join(dir, 'output'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'episode.json'), JSON.stringify({
    id: 'ep02_kopi', title: 'Kopi',
    intro: { beats: [] }, outro: { beats: [] },
    modules: [{ id: 'mod1_a', title: 'A', beats: [] }, { id: 'mod2_b', title: 'B', beats: [] }, { id: 'mod3_c', title: 'C', beats: [] }],
    youtube: { categoryId: '28', long: { title: 'Kopi panjang' } },
  }));
  for (const f of ['ep02_long_16x9.mp4', 'ep02_short_mod1_a_9x16.mp4', 'ep02_short_mod2_b_9x16.mp4', 'ep02_short_mod3_c_9x16.mp4']) {
    fs.writeFileSync(path.join(dir, 'output', f), 'x');
  }
  return dir;
};

test('packages numbers only rendered, unscheduled episodes', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-up-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  episodeFixture(root);
  const res = await runCli(['packages'], root);
  assert.equal(res.code, 0);
  assert.equal(res.out.ready.length, 1);
  assert.equal(res.out.ready[0].slug, 'ep02_kopi');
  assert.equal(res.out.counts.scheduled, 0);
});

test('a video already on the channel with the same title and publishAt is not inserted twice', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-up-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  episodeFixture(root);
  fs.writeFileSync(path.join(root, 'jobs', 'ep02_kopi.json'), JSON.stringify({
    slug: 'ep02_kopi', title: 'Kopi', stage: 'package_ready', candidates: [], gates: [{ gate: 'final', decision: 'approve' }, { gate: 'upload', decision: 'approve' }],
    failures: {},
    upload: { schedules: { long: '2026-12-05T19:00:00+07:00', mod1_a: '2026-12-06T19:00:00+07:00', mod2_b: '2026-12-07T19:00:00+07:00', mod3_c: '2026-12-08T19:00:00+07:00' }, results: {} },
  }));
  let inserts = 0;
  const { uploadPackage } = await import('../../lib/vidgen/uploader.mjs');
  const res = await uploadPackage(root, 'ep02_kopi', {
    dryRun: false,
    now: new Date('2026-12-04T10:00:00+07:00'),
    youtubeFactory: () => ({
      videos: {
        list: async () => ({ data: { items: [{ id: 'existing1', snippet: { title: 'Kopi panjang' }, status: { privacyStatus: 'private', publishAt: '2026-12-05T12:00:00.000Z' } }] } }),
        insert: async () => { inserts += 1; return { data: { id: 'new' } }; },
      },
      thumbnails: { set: async () => ({ data: {} }) },
    }),
  });
  assert.equal(inserts, 0, 'existing upload must be adopted, not re-inserted');
  assert.equal(res.out.adopted, 1);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/vidgen/cli-uploader.test.mjs`
Expected: FAIL — handler dan `uploadPackage` belum ada.

- [ ] **Step 3: Implement `lib/vidgen/uploader.mjs` + handlers**

`packages` handler: `formatPackages(listPackages(root))` → JSON `{ok, ready, scheduledCount, quota}` (kuota dari `loadQuota(root)`).

Urutan `upload`: (1) cek gate `final` + `upload`; (2) `loadQuota` + `canUpload`; (3) untuk setiap deliverable, bila `uploadRecord` ada dan `publishAt` sama → skip; bila ada tapi berbeda → `code 3`; (4) **sebelum insert**, `videos.list({part:['id','snippet','status'], forMine:true, maxResults:50})` untuk mencari judul sama + `publishAt` dalam ±60 detik → bila ketemu, adopsi (`adopted`, `recordUpload` dengan `videoId` itu) tanpa insert; (5) `uploadDeliverableToYoutube(...)`; (6) `verifyUpload`; (7) `recordUpload` + `recordUploadCost` per video (bukan di akhir batch) supaya crash tidak mengulang biaya; (8) ringkasan JSON.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vidgen/cli-uploader.test.mjs`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/vidgen.mjs lib/vidgen/uploader.mjs tests/vidgen/cli-uploader.test.mjs
git commit -m "feat(vidgen): schedule and upload video packages with quota and verification"
```

---

### Task 13: Profil `vidgen`, SOUL, skill, dan routing topic Telegram

**Files:**
- Create: `$HERMES_HOME/profiles/vidgen/SOUL.md`, `$HERMES_HOME/profiles/vidgen/skills/vidgen-telegram/SKILL.md`
- Modify: `gateway.profile_routes` di `config.yaml` (via skrip + backup), `ai-vid-gen/.env` (`VIDGEN_TELEGRAM_TARGET`)
- Test: verifikasi manual (tidak ada unit test)

**Interfaces:**
- Consumes: CLI `vidgen` (Task 9–12).
- Produces: profil yang menjawab perintah HP sesuai spec §11.2.

- [ ] **Step 1: Create the profile**

Run: `hermes profile create vidgen --clone --description "Remote production & uploader Sains 60 Detik"`
Expected: profil muncul di `hermes profile list`.

- [ ] **Step 2: Write SOUL.md and strip toolsets**

Tulis `$HERMES_HOME/profiles/vidgen/SOUL.md`: identitas operator remote, 8 gate, larangan (tanpa gate `clips_quote` tidak boleh jalan `stage clips`; tanpa gate `upload` tidak boleh upload; `classification` riset tidak boleh dinaikkan). Lalu `hermes -p vidgen config set platform_toolsets.telegram '["terminal","file","skills","clarify"]'` — kalau `config set` menolak list, edit `profiles/vidgen/config.yaml` dengan backup.

- [ ] **Step 3: Write the skill**

`skills/vidgen-telegram/SKILL.md` memuat: pemetaan kalimat → perintah CLI, format balasan per gate (dari `lib/vidgen/messages.mjs`), aturan "selalu `vidgen status <slug>` dulu", dan larangan mengarang hasil stage.

- [ ] **Step 4: Route the Telegram topic**

Minta user membuat topic "VidGen" dan mengirim satu pesan di sana; baca thread id baru dari `$HERMES_HOME/channel_directory.json`. Tambahkan route dengan skrip Python (baca YAML, append ke `gateway.profile_routes`, tulis via file sementara + `os.replace`, backup `config.yaml.bak-<ts>`), lalu `hermes gateway restart`.

- [ ] **Step 5: Verify the wiring for real**

Run: `hermes config get gateway.profile_routes`
Expected: memuat entry `vidgen` dengan `thread_id` yang benar.
Run: `hermes send -t "telegram:1141406029:<thread_id>" "uji routing vidgen"`
Expected: pesan masuk **di topic VidGen**, bukan DM utama (pitfall spec §16).
Run: kirim "status" dari topic itu → balasan harus menyebut `vidgen`/state job, bukan jawaban profil default.

- [ ] **Step 6: Record the notification target**

Tambahkan `VIDGEN_TELEGRAM_TARGET=telegram:1141406029:<thread_id>` ke `ai-vid-gen/.env` dan baris kosong yang sama ke `.env.example`. Verifikasi: `node scripts/vidgen.mjs status ep02_kopi` diikuti uji `notify` manual (`VIDGEN_DRY_NOTIFY=1` mencetak target, tidak mengirim).

- [ ] **Step 7: Commit (file proyek saja)**

```bash
git add .env.example docs/superpowers/specs/2026-11-28-vidgen-remote-control-design.md
git commit -m "docs(vidgen): record Telegram target variable for remote control"
```

---

### Task 14: Integrasi dry-run end-to-end + resume

**Files:**
- Create: `tests/vidgen/e2e-dryrun.test.mjs`, `tests/vidgen/fixtures/episode/` (episode.json + 4 file mp4 0-byte + words.json)
- Test: `tests/vidgen/e2e-dryrun.test.mjs`

**Interfaces:**
- Consumes: semua task sebelumnya.
- Produces: bukti spec §14 kasus 9–10.

- [ ] **Step 1: Write the failing test**

```js
// tests/vidgen/e2e-dryrun.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../../scripts/vidgen.mjs';

test('dry-run walks every gate to package_ready', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-e2e-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'episodes'), { recursive: true });

  await runCli(['new', '--title', 'Kopi pagi', '--pillar', 'health', '--slug', 'ep02_kopi', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'pick', '--approve', '--select', '1'], root);
  await runCli(['stage', 'ep02_kopi', 'research', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'research', '--approve'], root);
  await runCli(['stage', 'ep02_kopi', 'script', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'script', '--approve'], root);
  await runCli(['stage', 'ep02_kopi', 'vo', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'vo', '--approve'], root);
  await runCli(['stage', 'ep02_kopi', 'stills', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'stills', '--approve'], root);
  await runCli(['quote', 'ep02_kopi', '--clips', '5'], root);
  await runCli(['gate', 'ep02_kopi', 'clips_quote', '--approve'], root);
  await runCli(['stage', 'ep02_kopi', 'clips', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'clips', '--approve'], root);
  await runCli(['stage', 'ep02_kopi', 'render', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'final', '--approve'], root);

  const status = await runCli(['status', 'ep02_kopi'], root);
  assert.equal(status.out.stage, 'package_ready');
  const runs = JSON.parse(fs.readFileSync(path.join(root, 'episodes', 'ep02_kopi', 'status.json'), 'utf8')).runs;
  assert.deepEqual(runs.map((r) => r.stage), ['research', 'script', 'vo', 'stills', 'quote', 'clips', 'render']);
});

test('resume re-runs only the unfinished stage', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vidgen-e2e-'));
  fs.mkdirSync(path.join(root, 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'episodes'), { recursive: true });
  await runCli(['new', '--title', 'Kopi', '--slug', 'ep02_kopi', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'pick', '--approve', '--select', '1'], root);
  await runCli(['stage', 'ep02_kopi', 'research', '--dry-run'], root);
  await runCli(['gate', 'ep02_kopi', 'research', '--approve'], root);
  const res = await runCli(['resume', 'ep02_kopi', '--dry-run'], root);
  assert.equal(res.code, 0);
  assert.equal(res.out.ran, 'script');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/vidgen/e2e-dryrun.test.mjs`
Expected: FAIL — `package_ready` belum tercapai / `resume` belum mengembalikan `ran`.

- [ ] **Step 3: Fix the gaps the test exposes**

Perbaiki `applyGate` untuk gate `final` (set `package_ready`) dan `resume` (memilih stage pertama yang belum `stageComplete` dan gate-nya `approve`, mengembalikan `out.ran`). Artefak dry-run dibuat oleh masing-masing executor (`status.json` entri + file penanda minimal) supaya `artifactExists` konsisten.

- [ ] **Step 4: Run the whole suite**

Run: `node --test tests/vidgen/`
Expected: PASS semua (≈44 test), 0 skip.

- [ ] **Step 5: Commit**

```bash
git add tests/vidgen/e2e-dryrun.test.mjs tests/vidgen/fixtures scripts/vidgen.mjs lib/vidgen/state.mjs
git commit -m "test(vidgen): dry-run the full gate chain end to end"
```

---

### Task 15: Verifikasi manual bersama user (berbiaya, wajib persetujuan)

**Files:** tidak ada file baru. Ini gate manusia, bukan pekerjaan kode.

**Interfaces:**
- Consumes: seluruh CLI (Task 9–12) + profil Telegram (Task 13).
- Produces: bukti spec §14 kasus 11–12.

- [ ] **Step 1: Preflight tanpa biaya**

Run: `node scripts/vidgen.mjs packages`, lalu `node scripts/vidgen.mjs quote <slug-lama>`
Expected: daftar paket sesuai isi `episodes/` nyata (dua episode lama harus muncul sebagai `scheduled`), dan preflight Flow mengembalikan saldo tanpa membelanjakan kredit.

- [ ] **Step 2: Minta persetujuan user sebelum kredit dipakai**

Laporkan satu baris: jumlah clip yang akan dibuat, kredit yang akan dipakai, sisa saldo. **Berhenti** sampai user menyetujui.

- [ ] **Step 3: Episode nyata dari Telegram, gate demi gate**

Dari topic VidGen: `bikin video baru <topik>` → pilih kandidat → setujui/revisi script → VO → stills → `quote` → clips → render.
Expected: setiap gate mengirim artifact + tiga pilihan; kredit Flow terpakai hanya setelah gate `clips_quote`; `final.mp4` + 3 short muncul di `episodes/<slug>/output/`.

- [ ] **Step 4: Upload nyata satu paket**

`video siap upload` → pilih paket → isi 4 jadwal → `konfirmasi upload`.
Expected: 4 video `private` + `publishAt` persis seperti summary; `verifyUpload` lulus; `jobs/upload-quota.json` mencatat 4 insert.

- [ ] **Step 5: Rekap**

Laporkan ke user: judul, 4 URL, jadwal, kredit terpakai, unit kuota terpakai. Tidak ada klaim sukses tanpa read-back `videos.list`.
