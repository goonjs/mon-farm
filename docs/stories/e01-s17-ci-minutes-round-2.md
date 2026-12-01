# Story E01-S17: CI ประหยัดนาทีรอบ 2 — deploy dev ผ่าน Cloud Build, e2e/preview ตามที่ขอ, ข้ามงานที่ไม่จำเป็น

Status: Review (ค) ต้องเขียนเพิ่ม: นาที CI ก่อน/หลังจาก run จริง (median 3 รอบ) ใน Dev notes — AC ข้อสุดท้าย · CI เขียวบน head #103 `b4410ae` · ไม่พบรีวิวบน GitHub (#103 ไม่มี review/comment); รีวิวในไฟล์ (devops-ci-engineer 2026-10-11) ทำก่อน rebase 2026-10-14 · เดิม: Review (code merged #103, 2026-10-14; ตรวจเอกสาร 2026-11-27: label `e2e`/`preview` มีแล้ว · workflow `PR extras` รันจริงแล้ว · missing: นาที CI ก่อน/หลัง (median 3 รอบ) · การตัดสินใจของเจ้าของเรื่อง e2e ย้ายไปหลัง merge ยังไม่มีคำเจ้าของในสตอรี่)
Weight: 0.63
หมายเหตุเลขซ้ำ: E01 มีสองไฟล์ที่ใช้เลข S17 (e01-s17-semantic-color-tokens.md) — ไม่เปลี่ยนชื่อไฟล์ (M1 2026-11-30)
เงื่อนไขไปขั้นถัดไป: ทีม infra เก็บนาที CI ก่อน/หลังจาก run จริง (median 3 รอบ) ใส่ Dev notes → ติ๊ก AC ข้อสุดท้าย → Done; ที่ยังเปิดต่อ: ดู run ที่ติด label `preview` (และติดทั้งสอง) กับ PR draft จริงหนึ่งครั้ง และคำเจ้าของยอมรับ "e2e รันหลัง merge หรือเมื่อติด label" · ใคร: ทีม infra (แล้วเจ้าของ) · รอ: ทีม infra · เดิม: (1) ทีม infra เก็บนาที CI ก่อน/หลังจาก run จริงใส่ Dev notes และดู run ที่ติด label `preview` (กับติดทั้งสอง) และ PR draft จริงหนึ่งครั้ง (2) เจ้าของยอมรับข้อแลกเปลี่ยน "e2e รันหลัง merge หรือเมื่อติด label" เป็นคำของเจ้าของ (ข้อในหัวข้อ "ต้องให้เจ้าของทำ/อนุมัติ") → Done · ใคร: ทีม infra, เจ้าของ · รอ: ทีม infra และเจ้าของ

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- PRD: NFR-6
- ต่อจาก: E01-S05 (รอบ 1: ข้ามเอกสารล้วน, e2e ใช้ `dist` เดิม, cache Playwright), ADR 0001 (Firebase Hosting)
- ที่มา: โควตา GitHub Actions ของ repo private เต็ม (เจ้าของ 2026-10-11) สั่ง 4 ข้อ:
  (1) ย้าย deploy ไป Google Cloud Build (2) ไม่รัน e2e และ preview ทุก PR (3) reuse artifact / cache เท่าที่ทำได้
  (4) หาวิธีลดนาทีเพิ่ม

## คำอธิบาย

ลดนาที GitHub Actions ที่ใช้ต่อการเปลี่ยนแปลง โดยไม่ลดการตรวจของเดิมที่ต้องมีก่อนขึ้น production

## การตัดสินใจ (ออกแบบ)

| เรื่อง | ตัดสิน | เหตุผล |
|---|---|---|
| deploy dev | **เปลี่ยนแล้ว (2026-10-14):** เตรียม Cloud Build (`cloudbuild.yaml` + runbook) ไว้เป็นทางเลือก แต่ตั้ง trigger ไม่สำเร็จและเจ้าของเปิด repo เป็น public จึงคง `deploy-dev.yml` อัตโนมัติ — เดิมตั้งใจให้ Cloud Build trigger ที่ push เข้า `dev` แทน | ใช้โควตา Cloud Build ฟรี 2,500 นาที/เดือน ไม่แตะโควตา GitHub; ตัดงาน build ซ้ำที่เคยเกิดทุก merge |
| e2e บน PR | ไม่รันอัตโนมัติ; รันเมื่อติด label `e2e` (workflow `pr-extras.yml`) และ **รันเสมอหลัง merge เข้า dev/main** | e2e ~150 วิจาก ~5 นาที (ตัวใหญ่สุด) แต่ยังเป็นด่านสุดท้ายก่อนถึงผู้ใช้ dev; PR ที่เสี่ยงติด label ได้ |
| preview บน PR | รันเมื่อติด label `preview` เท่านั้น | preview ต้องผ่าน build + deploy; ส่วนใหญ่ไม่มีใครเปิดดู |
| label อยู่ workflow แยก | `pr-extras.yml` ไม่ใช่ `ci.yml` | การติด label ไม่ไปรัน `changes`/`verify` ซ้ำ |
| Firestore rules tests | บน PR รันเมื่อไฟล์ rules/indexes/firebase.json/ทดสอบ/dependency/ci.yml เปลี่ยน; บน push รันเสมอ | ตัด setup-java + emulator ออกจาก PR ส่วนใหญ่ (`scripts/ci-changes.mjs` ออก `rules=`) |
| PR แบบ draft | ไม่รันอะไรจนกว่าจะ ready for review | ไม่จ่ายนาทีกับงานที่ยังไม่เสร็จ |
| อัปโหลด `dist` | เฉพาะ run ที่มี job e2e (push) | PR ไม่มี e2e ใน ci.yml แล้ว |

## Acceptance criteria

- [x] `scripts/ci-changes.mjs` ออก `rules=true|false` เพิ่ม; อ่าน diff ไม่ได้/ว่าง → `true`; มี unit test เขียนก่อน (แดง 5 → เขียว 14/14)
- [x] `ci.yml`: PR ไม่มี job `e2e`/`preview`; push dev/main ยังรัน `changes → verify → e2e` ครบ
- [x] `ci.yml`: draft PR ถูกข้าม; ประเภท PR = opened, synchronize, reopened, ready_for_review
- [x] `ci.yml`: ขั้น rules tests (JDK, cache emulator, test) รันบน PR เฉพาะ `rules=true`
- [x] `pr-extras.yml`: label `e2e` รัน e2e, label `preview` deploy preview; ทั้งคู่ใช้ install+build ครั้งเดียว; ไม่รันกับ fork/draft; label อื่นไม่ทำอะไร
- [x] `cloudbuild.yaml` + runbook `docs/runbooks/cloud-build-deploy-dev.md` เป็นทางเลือก (ไม่ใช้งานตอนนี้); `deploy-dev.yml` ยัง push-triggered
- [~] Cloud Build trigger: ยกเลิกตอนนี้ (ตั้งไม่สำเร็จ, repo public)
- [x] **เจ้าของ:** สร้าง label `e2e` และ `preview` ใน GitHub (ไม่งั้นติดไม่ได้) — ตรวจ 2026-11-27 `gh label list`: `e2e` "Run e2e on this PR", `preview` "Deploy a preview for this PR"
- [ ] บันทึกนาที CI ก่อน/หลังจาก run จริง (median 3 รอบ) ใน Dev notes — ทำได้หลัง merge

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E01-q-full-check-every-change` 2026-12-01T04:57:28.290Z: "ก · (แนะนำ) ตรวจเต็มทุกครั้งก่อนรวมงาน เพราะตอนนี้ไม่เสียเงินแล้ว"
  → ตรวจเต็ม (รวม e2e) ทุกครั้งก่อนรวมงาน เพราะตอนนี้ไม่เสียเงินแล้ว — การเปลี่ยนสิ่งที่ CI ตรวจเป็นงาน critical (AGENTS.md) ต้องทำใน PR แยกที่เจ้าของสั่ง merge เอง

## Offline / sync behavior

- N/A — CI เท่านั้น ไม่แตะข้อมูล

## Test plan

- [x] unit: `needsRulesTests` (ข้ามโค้ดแอป, รันเมื่อแตะ rules/dependency/workflow, รายการว่างปลอดภัย, ไม่จับ substring)
- [x] parse YAML ทุกไฟล์ที่แก้ได้ (`yaml` ใน node_modules)
- [x] PR ทดสอบ: ไม่ติด label → เห็นแค่ `changes`+`verify` และไม่มี e2e/preview — ตรวจ 2026-11-27: `PR extras` ของ #246 และ #239 (ไม่ติด label) เป็น skipped
- [~] PR ทดสอบ: ติด `e2e` → `PR extras` รัน e2e; ติด `preview` → ได้ URL; ติดทั้งสอง → build ครั้งเดียว — ตรวจ 2026-11-28: label `e2e` รันจริง เช่น run 44867370089 (2026-11-21, build=success, e2e=success, preview=skipped) · ยังไม่ได้ดู run ที่ติด `preview` ผ่าน label หรือติดทั้งสอง
- [~] PR draft → ไม่มี run; กด Ready for review → เริ่ม — ตรวจ 2026-11-28: มีในโค้ด (`ci.yml:46-47`, `pr-extras.yml:47`) แต่ยังไม่ได้เห็นจาก PR draft จริง
- [~] push เข้า dev → `Cloud Build` deploy สำเร็จ; GitHub ไม่มี `Deploy Dev` run — ไม่ใช้แล้ว: ตัดสิน 2026-10-14 คง `deploy-dev.yml` (ตาราง "การตัดสินใจ") · `Deploy Dev` บน GitHub สำเร็จ เช่น run 46029737849

## ต้องให้เจ้าของทำ/อนุมัติ

- อนุมัติ push / เปิด PR ของ story นี้ (ต่อครั้ง)
- ข้อ Cloud Build ใน runbook (สร้าง service account, เชื่อม GitHub, สร้าง trigger) และสร้าง label
- `docs/process.md` บอกว่า PR ทุกอันต้องรัน build, unit test, lint — ยังเป็นจริง (verify รันทุก PR);
  สิ่งที่เปลี่ยนคือ e2e ย้ายไปหลัง merge หรือ label — **เจ้าของต้องยอมรับข้อแลกเปลี่ยนนี้**:
  โค้ดที่ทำ e2e พังอาจเข้า dev ก่อนถูกจับ (ถ้าไม่ได้ติด label) แล้ว CI บน dev จะแดง
- required checks ใน branch protection: ไม่ต้องเพิ่ม `e2e`/`preview` (ถูกข้ามแล้วนับว่าผ่าน) ตามที่ตัดสินไว้ใน E01-S05 D8

## หลัง rebase บน dev (2026-10-14)

dev เดินไปมาก (#83 ตัวแปร `EXPO_PUBLIC_*` ตอน build, #84 preview site, preview comment + `preview-cleanup.yml`,
test `ci-workflow.test.ts` ที่บังคับ `include-hidden-files` ทุก upload) จึงปรับให้ตรง: ย้าย job `preview` ของ ci.yml
(รวม check PR ยังเปิด + comment URL) ไปอยู่ `pr-extras.yml`, ใส่ env `EXPO_PUBLIC_*` ใน build ของ pr-extras และ `cloudbuild.yaml`,
ใส่ `include-hidden-files` ทุก upload. `preview-cleanup.yml` ใช้ได้ตามเดิม (ลบ channel `pr-N` เมื่อปิด PR)

## Verification

- [x] Sandbox run: `npx vitest run scripts/` เขียว, YAML parse ผ่าน (ci, pr-extras, deploy-dev, cloudbuild)
- [~] ยังไม่ได้รันบน GitHub / Cloud Build จริง (ต้อง push + ตั้ง trigger = ขั้นตอนเจ้าของ) — ตรวจ 2026-11-28: รันบน GitHub จริงแล้ว (CI ของ push เข้า dev `changes → verify → e2e` เช่น run 46029737824 · `PR extras` เช่น run 44867370089) · Cloud Build ไม่ใช้แล้ว (2026-10-14)
- [ ] Screenshots: N/A (ไม่มี UI)

## Dev notes

ข้อเสนอเพิ่มเติมที่ **ยังไม่ทำ** (ต้องตัดสินใจหรือวัดก่อน):

- เปลี่ยน repo เป็น public → Actions ฟรีไม่จำกัด (ตรวจความลับแล้ว ไม่พบใน tree/ประวัติ; ดูอีเมลสรุป 2026-10-11)
- รวม job `verify` และ `e2e` เป็นหนึ่ง job → ประหยัด `npm ci`+checkout อีกรอบและการปัดนาทีขึ้น แต่ขัดกับ fail-fast ที่ S05 ออกแบบ
- cache Metro/expo สำหรับ `build:web` — ยังไม่วัดว่าได้ผล จึงไม่ใส่
- `Deploy Prod` build ใหม่ทั้งหมด (ไม่แชร์ artifact ข้าม workflow) — รันน้อย ไม่คุ้ม
- ลดเวลา e2e เอง (150 วิ, ตัวใหญ่สุด): shard ไม่ลดนาทีรวม; ลดจำนวนเทสต์/ทำให้เทสต์เร็ว เป็นงานของ story แยก

## Code review

- Reviewer (separate agent/session): subagent `devops-ci-engineer` (ไม่ได้เขียนโค้ดนี้), 2026-10-11 — ไม่มี must-fix, 3 should-fix
- Findings / Resolution:

| # | ระดับ | ประเด็น | ผล |
|---|---|---|---|
| 1 | should-fix | label อื่นที่ไม่เกี่ยว (เช่น `bug`) ยกเลิก run e2e/preview ที่กำลังรัน เพราะ concurrency group เดียวกัน | แก้: label ที่ไม่ใช่ e2e/preview ได้ group แยก (ต่อ run_id) |
| 2 | should-fix | โค้ด PR (npm install scripts, build) รันใน job ที่มี `id-token: write` | แก้: แยก 3 job — `build` และ `e2e` สิทธิ์ `contents: read`; เฉพาะ `preview` มี `id-token` และไม่ติดตั้ง dependency |
| 3 | should-fix | Cloud Build ไม่ยกเลิก build เก่า → dev อาจค้าง commit เก่า | บันทึกใน runbook ("ข้อควรรู้") ยอมรับสำหรับ dev |
| nit | | build รันโดยไม่มีตัวแปร deploy ทั้งที่ขอแค่ preview | แก้: ขั้น `What was asked for` ตัดสินก่อน build |
| nit | | preview ไม่ควรถูกซ่อนเมื่อ e2e แดง | แก้: `preview` เป็น job อิสระ |
| nit | | re-run ใช้ label เก่า | ยอมรับ: ติด/ถอด label แล้วรันใหม่แทนการ re-run |
| nit | | `gcloud config set project` เปลี่ยนค่าเครื่อง | บันทึกใน runbook |

## QA notes

- ตรวจเอกสาร 2026-11-27: `PR extras` สำเร็จจริงหลายครั้ง (เช่น 2026-11-21 "feat(e15-s07): sale day ends on the home") · push เข้า dev รัน CI `changes → verify → e2e` ครบ (เช่น `a18db4e` run 46029737824) · `Deploy Dev` ยังเป็น GitHub workflow ตามการตัดสิน 2026-10-14 (ข้อ Cloud Build ใน Test plan จึงไม่ใช้แล้ว) · vitest 1559/1559 (รวม `scripts/`)
