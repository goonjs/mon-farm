# Story: เลขรุ่นแอปอัตโนมัติ + คะแนนน้ำหนักรุ่น

Status: Review (owner agreed AC 2026-11-29 "ก · ก · ตกลง AC ตามคำตอบ Q1–Q6 เริ่มทำ script ได้ (แนะนำ)" — แดชบอร์ด `answers/s30-ac` · คัดแยก 2026-11-30: merged #260 `f068d7a`, #261, #262 `86439bf` · รีวิวอิสระบน #260 (3 รอบ) และ #262 · CI เขียวรวม job `version` · เลขรุ่นขึ้นเองบน dev แล้ว (0.3.7) · ขาด: ติ๊ก AC และกรอกส่วน Code review)
Weight: 0.62
เงื่อนไขไปขั้นถัดไป: ติ๊ก AC ที่มีหลักฐานจาก #260/#261/#262 และกรอกส่วน Code review ด้วยรีวิวบน PR → Done · ใคร: ทีม dev · รอ: ลีดสั่งงาน (เดิม: PR script + workflow + กฎ ผ่าน review อิสระ CI เขียว แล้วเจ้าของ merge เอง — ทำแล้ว)

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- เลข story: E01-S30 (ลีดเป็นคนให้)
- ที่มา (คำพูดเจ้าของคำต่อคำ 29 พ.ย. 2026 จากสรุปที่เจ้าของวางในแชตลีด):
  - "ส่วนที่จะแสดง ผมเลือกแบบ ข และ CI script ควร gen เลขได้ โดย script ควรอยู่ใน repo และจะรันใน cloud session claude หรือ github action ก็ได้" (แดชบอร์ด `answers/e01-s28-version-line-source`)
  - "เลขรุ่นแอป 1 และ 2 ที่ด่านเงินทำไป ผมไม่อนุญาต การนับเลขรุ่นให้ไปตามกฏของผมเรื่อง package.json ให้แก้กลับด้วย"
- เกี่ยวข้อง: E01-S19 (หน้า "เครื่องนี้" — บรรทัดรุ่น), E01-S28 (ด่านเลขรุ่นของหน้าเงิน `APP_RELEASE` ใน `src/core/finance-scope.ts`)
- ของเดิม: `scripts/release.mjs` + `scripts/conventional.mjs` (Deploy Prod คิดเลข major/minor/patch จาก Conventional Commits), `.github/workflows/deploy-dev.yml` (build + deploy dev ทุก push เข้า dev)

## Description

เลขรุ่นแอป (`version` ใน `package.json`) ขึ้นเองหลังทุก PR ที่ merge เข้า `dev` โดยคิดจากสองอย่าง:

- **คะแนนน้ำหนักรุ่น** — งานก่อน 1.0 มีคะแนนรวม 100 แบ่งให้แต่ละ epic แล้วแต่ละ story; story ที่ Done นับคะแนน
- **จำนวน PR** ที่ merge เข้า `dev` ตั้งแต่เลขกลางเปลี่ยนครั้งล่าสุด

รูปแบบ `0.<กลาง>.<หลัง>`:

| ส่วน | ความหมาย |
|---|---|
| หน้า | `0` จนคะแนนครบ 100% แล้วเป็น `1` (S30-Q1 = ก) |
| กลาง | ทุก 10% ของคะแนน = 1 (คะแนน 23% → `2`) |
| หลัง | เริ่ม `0` นับ PR ที่ merge เข้า `dev` ตั้งแต่เลขกลางขึ้นครั้งล่าสุด กลับเป็น `0` เมื่อเลขกลางขึ้น |

เลิกนับรายสัปดาห์ เลขอ่านจาก `package.json` ที่เดียว

### ขอบเขตของ story นี้ (แบ่ง PR)

1. **PR นี้ (docs):** story + AC + น้ำหนัก epic ที่เสนอ + คำถาม
2. **PR script + workflow + กฎ (critical — เจ้าของ review และ merge เอง):** `scripts/version.mjs` + test, ขั้นใน `deploy-dev.yml`, การแก้ `AGENTS.md` / `docs/process.md`
3. **PR ใส่ `Weight:`** ในไฟล์ epic และ story ทุกไฟล์ (หลังเจ้าของตกลงตัวเลข)
4. **ไม่อยู่ใน S30:** บรรทัดรุ่นบนหน้า "เครื่องนี้" (PR แยก ภายใต้ E01-S19), การแก้ `APP_RELEASE` ของด่านเงินกลับไปใช้ `package.json` (PR ของ E01-S28 หลัง script เลขรุ่น merge — S30-Q6 = ก)

## Acceptance criteria

### ก. คะแนนน้ำหนักรุ่น (กฎ Weight)

- [ ] **S30-AC1** ไฟล์ epic ทุกไฟล์มีบรรทัด `Weight: <คะแนน>` (คงที่ ไม่ต้องเท่ากันทุก epic) รวมทุก epic = 100 · epic "หลัง 1.0" เขียน `Weight: 0 (หลัง 1.0)`
- [ ] **S30-AC2** ไฟล์ story ทุกไฟล์มีบรรทัด `Weight: <คะแนน>` ใต้ `Status:` คะแนน epic หารเท่ากันให้ story ที่นับ (ทศนิยมไม่เกิน 2 ตำแหน่ง story สุดท้ายตามลำดับเลขรับเศษ) · ผลรวม Weight ของ story ใน epic = Weight ของ epic (script ตรวจ คลาดได้ไม่เกิน 0.01)
- [ ] **S30-AC3** นับคะแนนเมื่อ `Status: Done` เท่านั้น · `Cancelled` / `Superseded` ไม่นับและ Weight = 0 · `Deferred` และงาน "หลัง 1.0" Weight = 0 และเขียน `(หลัง 1.0)` ชัด
- [ ] **S30-AC4** แบ่ง story = แบ่ง Weight ของ story เดิม (ผลรวมเท่าเดิม) · ดึง story Deferred กลับมา = ตัด Weight จาก story อื่นที่ยังไม่ Done ใน epic เดียวกัน · ตัวหารรวม (100) ไม่เปลี่ยน
- [ ] **S30-AC5** เลขกลางไม่ถอย: ถ้าคะแนนที่คำนวณได้ต่ำกว่าเลขกลางใน `package.json` (เช่น story Done ถูกเปิดใหม่) script คงเลขกลางเดิม และพิมพ์เตือนใน log ของ workflow
- [ ] **S30-AC6** กฎ freeze: ไม่เพิ่ม epic หรือ story ใหม่จนถึง 1.0 (story E10/E13 ที่วางแผนไว้ก่อนกฎนี้ ลีดจัดลำดับ) · งานใหม่ที่จำเป็น = แบ่งจาก story ที่มีอยู่ (AC4)

น้ำหนัก epic (ชุดปัจจุบัน — แทนชุด S30-Q3 เดิมตาม `e17-weight` = ก, 29 พ.ย. 2026):

| Epic | Weight | เหตุผลสั้น |
|---|---|---|
| E01 ฐานระบบ sync/backend/CI | 17 | sync ข้ามเครื่องคือหัวใจ offline-first ยังค้างหลาย story |
| E02 เข้าสู่ระบบ + กลุ่มฟาร์ม | 10 | ต้องมีก่อนใช้หลายเครื่องจริง |
| E03 ข้อมูลหลัก | 8 | ส่วนใหญ่ทำแล้ว เหลือไม่มาก |
| E04 ชั่งขาย | 20 | งานหลักทุกวันของฟาร์ม |
| E05 กระทบยอด + จ่ายคนกรีด | 12 | เงินคนกรีดต้องถูก |
| E06 ปุ๋ย (หักหนี้) | 5 | ส่วนใหญ่ Done แล้ว |
| E11 การเงิน | 9 | รายจ่าย/หนี้/คืนเงิน |
| E15 เตรียมการขาย | 5 | |
| E16 ดูแลสวน | 4 | ส่วนใหญ่ Done แล้ว |
| E13 หน้าประวัติ (บางส่วน) | 4 | นับ 4 story: ตารางตามวันที่ สรุปตามช่วง ปฏิทิน วิเคราะห์ผลผลิต (S30-Q2 = ก + `e13-yield-story` = ข) ที่เหลือ Weight 0 |
| E17 เชื่อมแอปรายรับรายจ่าย (JotWai, INT-2) | 6 | ยังไม่มี story — นับ 0% จนกว่าจะมี story ที่ Done |
| E07, E08, E09, E10, E12, E14 | 0 (หลัง 1.0) | ตามสรุปกับเจ้าของ |
| **รวม** | **100** | |

ที่มา: ชุดแรกเจ้าของเลือกใน S30-Q3 = ก (E01 20 · E11 12 ไม่มี E17) · ชุดปัจจุบันจากคำตอบเจ้าของ `answers/e17-weight` 2026-11-29T09:15:48Z "ก · E17 = 6 · E01 17 · E11 9 (แนะนำ)" · ตัวหารรวมยังเป็น 100 · script อ่านรายชื่อ epic และผลรวมจากไฟล์ (ไม่ hard-code)

### ข. script คำนวณเลข (`scripts/version.mjs`)

- [ ] **S30-AC7** `node scripts/version.mjs compute` อ่าน git + ไฟล์ใน repo แล้วพิมพ์เลขรุ่น ไม่ต้องใช้เน็ต ไม่ผูก GitHub API ไม่มี dependency ใหม่ — รันได้ทั้งใน GitHub Action และ cloud session
- [ ] **S30-AC8** idempotent: รันซ้ำบน commit เดิมได้เลขเดิมเสมอ · commit ที่ script เขียนเอง (`chore(version): <เลข>`) ไม่นับเป็น PR
- [ ] **S30-AC9** นับ PR = commit แบบ first-parent บน `dev` ที่มาจาก PR (squash `… (#N)` หรือ `Merge pull request #N`) หลัง commit ล่าสุดที่เลขกลางเปลี่ยน · ไม่นับ: commit bump, commit release ของ Deploy Prod, back-merge ของ hotfix (S30-Q5 = ก)
- [ ] **S30-AC10** `node scripts/version.mjs apply` เขียนเลขลง `package.json`, `app.json` (`expo.version`) และ `package-lock.json` (สองที่ของ root) — แก้เฉพาะบรรทัด version
- [ ] **S30-AC11** `node scripts/version.mjs check <base>..<head>` ตรวจว่า diff แก้เฉพาะบรรทัด version ใน 3 ไฟล์นั้น และเลขตรงกับที่ `compute` ได้บน head · ผ่าน = exit 0 · ไม่ผ่าน = exit 1 พร้อมเหตุผล
- [ ] **S30-AC12** `node scripts/version.mjs weights` ตรวจกฎ AC1–AC3 (ทุกไฟล์มี Weight, ผลรวมถูก, Deferred/หลัง 1.0 = 0) — ใช้ใน CI เมื่อ PR แก้ `docs/epics/` หรือ `docs/stories/`

### ค. workflow หลัง merge เข้า dev (วิธี A — เจ้าของเลือก)

- [ ] **S30-AC13** ใน `deploy-dev.yml` ก่อน build: รัน `compute` → ถ้าเลขต่างจาก `package.json` ให้ `apply`, commit `chore(version): <เลข>` แล้ว push เข้า `dev` → build + deploy รอบเดียวกันด้วยเลขใหม่
- [ ] **S30-AC14** ไม่วนซ้ำ: push จาก `GITHUB_TOKEN` ไม่ปลุก workflow อีกรอบ และ script เห็นเลขตรงแล้วไม่ commit
- [ ] **S30-AC15** push ล้ม (เช่นมี PR อื่น merge แทรก): ดึง `dev` ล่าสุด คำนวณใหม่ ลองซ้ำไม่เกิน 3 ครั้ง · ยังล้ม = deploy ต่อด้วยเลขเดิม และส่ง `⚠️ BLOCKED` ไป `#farm-ai-alerts` ผ่าน `scripts/notify.sh` · รอบถัดไปแก้เลขเอง (idempotent)
- [ ] **S30-AC16** ทางสำรอง: รัน script เดียวกันใน cloud session แล้วเปิด PR ที่แก้เฉพาะ version
- [ ] **S30-AC17** Deploy Prod ไม่คิดเลขเองอีก (S30-Q4 = ก): tag `v<เลขใน package.json>` · changelog ยังเก็บจาก Conventional Commits ตั้งแต่ tag ก่อน · `release.mjs lint` ใช้ต่อเหมือนเดิม

### ง. กฎใน AGENTS.md / docs/process.md (PR critical)

- [ ] **S30-AC18** workflow นี้เป็นผู้เขียนคนที่สามที่ push `dev` ได้ (ต่อจาก Deploy Prod และ Back-merge) — push ได้เฉพาะ commit `chore(version): …` ที่แก้เฉพาะบรรทัด version
- [ ] **S30-AC19** ข้อยกเว้นกฎ merge: PR ที่แก้เฉพาะ version ใน `package.json` / `app.json` / lockfile merge ได้โดยไม่รอเจ้าของ เมื่อ `version.mjs check` ใน CI ผ่าน (script ตรวจ ไม่ใช่ agent) และ CI เขียว · เงื่อนไขอื่นของกฎ merge (review อิสระ, head commit, ไม่ใช่ draft) ยังอยู่
- [ ] **S30-AC20** กฎ Weight และ freeze (AC1–AC6) เขียนใน `docs/process.md` และแม่แบบ story มีบรรทัด `Weight:`

### สิ่งที่เจ้าของต้องตั้งเอง (ไม่ใช่โค้ด)

- branch protection ของ `dev` (ถ้ามี) ต้องให้ `github-actions[bot]` push ได้
- ถ้า repo กลับเป็น private: ขั้นนี้ใช้นาที Actions เพิ่มประมาณไม่ถึง 1 นาทีต่อ merge (ไม่มี `npm ci` เพิ่ม — script ใช้ node อย่างเดียว) — ทีมวัดจริงใน PR script

## Offline / sync behavior

N/A — ไม่แตะข้อมูลในแอป event log หรือ sync · เลขรุ่นเป็นค่าตอน build

## Test plan

_เขียน test ก่อน แดงก่อน (ไฟล์ `scripts/version.test.ts` ด้วย Vitest แบบเดียวกับ `conventional.test.ts`)_

- [ ] คะแนน: ชุด story สมมติ (Done/Draft/Cancelled/Deferred) → คะแนนและเลขกลางถูก · 9.99% → `0` · 10% → `1` · 100% → `1.0.0` (ตาม Q1)
- [ ] ตรวจ Weight: ผลรวมผิด / ไม่มีบรรทัด / Deferred ที่มี Weight > 0 → error
- [ ] นับ PR: repo git ชั่วคราวในเทสต์ — squash `(#N)`, merge commit, commit bump, release commit, back-merge → นับถูกตาม AC9
- [ ] idempotent: รัน compute 2 ครั้ง + หลัง apply + commit bump → เลขเดิม
- [ ] เลขกลางไม่ถอย (AC5)
- [ ] `check`: diff แก้เฉพาะ version → ผ่าน · แก้บรรทัดอื่นด้วย → ไม่ผ่าน · เลขไม่ตรง → ไม่ผ่าน
- [ ] workflow: test แบบอ่านไฟล์ YAML (แบบ `ci-workflow.test.ts`) — ขั้น version อยู่ก่อน build, retry 3, แจ้ง BLOCKED

## Verification

- [ ] Sandbox run: รัน `compute` บน `dev` จริง แสดงเลขที่ได้ + จำนวน PR ที่นับ (แนบใน QA notes)
- [ ] Screenshots: N/A (ไม่มี UI ใน story นี้)

## คำถามเจ้าของ (ตอบครบแล้ว 29 พ.ย. 2026 14:55–15:01 น. ในแดชบอร์ด คำต่อคำ)

- **S30-Q1** `answers/ver-1-0-meaning`: "ก · ก · ใช่ 1.0 = ครบ 100% (แนะนำ)"
- **S30-Q2** `answers/e13-weight`: "ก · ก · นับเฉพาะ 3 story: ตารางตามวันที่ สรุปตามช่วง ปฏิทิน ที่เหลือ Weight 0 (แนะนำ)" และ `answers/e13-yield-story`: "ข · ข · ร่างแล้วนับ Weight ก่อน 1.0" → E13 นับ 4 story (เพิ่มวิเคราะห์ผลผลิต)
- **S30-Q3** `answers/s30-q3-epic-weights`: "ก · ก · ใช้ตารางที่ทีมเสนอ (แนะนำ)" — แทนที่แล้วด้วย `answers/e17-weight` 2026-11-29T09:15:48Z "ก · E17 = 6 · E01 17 · E11 9 (แนะนำ)"
- **S30-Q4** `answers/s30-q4-deploy-prod`: "ก · ก · Deploy Prod เลิกคิดเลขเอง ใช้เลขใน package.json เป็น tag และทำ changelog ต่อ (แนะนำ)"
- **S30-Q5** `answers/s30-q5-count-prs`: "ก · ก · ทุก PR ยกเว้น PR ที่แก้เฉพาะเลขรุ่น และ back-merge ของ hotfix (แนะนำ)"
- **S30-Q6** `answers/s30-q6-money-gate`: "ก · ก · ทำเป็น PR ของ E01-S28 แยกจาก S30 หลัง script เลขรุ่น merge (แนะนำ)"
- **AC** `answers/s30-ac`: "ก · ก · ตกลง AC ตามคำตอบ Q1–Q6 เริ่มทำ script ได้ (แนะนำ)"

## Dev notes

- 2026-11-29 (ทีม dev, ร่างแรก): ของเดิม `release.mjs plan/apply` ขึ้น minor ทุกครั้งที่มี `feat` — ถ้าใช้คู่กับ script ใหม่ Deploy Prod จะเขียนทับเลขที่ dev คิด (เช่น 0.3.5 → 0.4.0) จึงเสนอ S30-Q4 ก · `release.mjs lint` และ `conventional.mjs` (กฎ commit, changelog) ใช้ต่อ ไม่แตะ
- เลขตอนนี้ `0.1.0` (ไม่เคยมี tag `v*`) · ก่อนไฟล์มี `Weight:` คะแนน = 0 → เลขจะเป็น `0.0.N` ซึ่งถอยจาก `0.1.0` ดังนั้นเปิด workflow หลัง PR ใส่ Weight merge แล้วเท่านั้น
- วิธีหา "commit ล่าสุดที่เลขกลางเปลี่ยน" แบบไม่ช้า: ไล่เฉพาะ commit first-parent ที่แตะ `docs/epics/` หรือ `docs/stories/` แล้วคำนวณคะแนนจากไฟล์ใน commit นั้น (`git show`) — ทีมจะวัดเวลาจริงใน PR script
- 2026-11-29: ใส่คำตอบ Q1–Q6 + AC จากแดชบอร์ด → Ready (ลีด 7 แจ้ง, ทีมอ่านคำตอบในแดชบอร์ดเองแล้ว)
- 2026-11-29 (หลัง `e17-weight`): ตาราง Weight ใช้ชุดใหม่ · **PR ใส่ Weight ต้องมีไฟล์ epic E17** ที่มี `Weight: 6` ไม่งั้นผลรวมตามไฟล์จะเป็น 94 — รายละเอียด E17 ยังไม่เขียน (ลีดสั่ง) · ข้อนี้สวนกับกฎ freeze (AC6) แต่เป็นการเลือกของเจ้าของ
- 2026-11-29 (ผู้รีวิว #260 N2): AC5 ทำโดยใช้ **ระดับสูงสุดในประวัติ first-parent ของ dev** แทนการเทียบกับเลขใน `package.json` — ผลตรงเจตนา (เลขกลางไม่ถอย) และคำนวณจาก git อย่างเดียวจึงได้เลขเดิมทุกครั้ง · commit ที่ Weight ผิดกฎไม่นับตอนไล่ประวัติ (N1)
- `deploy-dev.yml` ตั้ง `cancel-in-progress: true` — รอบที่ถูกยกเลิกอาจไม่ได้ bump แต่รอบถัดไปคำนวณใหม่ครบ (AC8)

## Code review

- Reviewer (separate agent/session):
- Findings:
- Resolution:

## QA notes
