# Story E11-S04: เงินเดือนผู้จัดการสวน

Status: Done (ปิดสตอรี่ 2026-12-02 dev team 11: SAL-1–SAL-5 มีเทสต์ครบ ดู Verification · owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน) · คำตอบเจ้าของทุกข้ออยู่ในหัวข้อ "คำตอบเจ้าของ" ด้านล่าง ยกคำตรงตัวพร้อมวันที่) · เดิม: In Progress (#308 merged · SAL-1 #310 merged · ข้ามเดือนต่อคน: คำตอบเจ้าของ `E11-q-salary-paid-month-stays` "ก · (แนะนำ) เก็บเดือนที่จ่ายแล้วไว้ — เงินที่จ่ายไปแล้วไม่หาย (อาจเห็น 2 รายการ ให้คุณลบเอง)" · `E11-q-salary-skip-per-person` "ก · (แนะนำ) ข้ามเฉพาะผู้จัดการคนที่ลงเงินเดือนให้แล้ว" · `E11-q-salary-entry-recipient` "ก · (แนะนำ) หมวดเงินเดือนถาม "จ่ายให้ใคร" (เลือกผู้จัดการ) ใช้ช่องคนที่มีอยู่แล้ว · รายการเก่าที่ไม่มีชื่อ ข้ามเดือนนั้นของทุกคนเหมือนเดิม" แดชบอร์ด 2026-12-02) · Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน)) · เดิม: Draft (AC ทีมเลือก: แอปลงเงินเดือนให้ทุกเดือน ตามขอบเขตอีพิก "เงินเดือนผู้จัดการ (15,000/เดือน)" + ตรรกะที่มีแล้วใน ledger.ts · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด "ถามเจ้าของให้น้อยที่สุด" · รอลีดตั้ง Ready — M3 2026-11-30)
Weight: 1.41 (0.53 เดิม + 0.88 จาก E11-S06/S07/S08/S09/S12 ตาม `answers/m3-scope` 2026-12-01 "ย้าย Weight ไป S04 S05 S16")

## Context

- Epic: `docs/epics/e11-finance.md`
- PRD: FIN-2, FIN-5, FIN-9
- ขึ้นกับ: E11-S01, E11-S02

## คำอธิบาย

เงินเดือนอาจารย์สมหวัง 15,000 บาท/เดือน เจ้าของจ่าย สร้างเป็นรายการประจำเดือน
แยกจากเงินที่ท่านสำรองจ่ายแทนสวน

## Acceptance criteria

- [x] ตั้งเงินเดือนประจำ: ผู้รับ, จำนวน 15,000 บาท, ผู้จ่าย = เจ้าของ, วันเริ่ม (FIN-5)
- [x] ระบบสร้างรายการเดือนที่จะถึงเป็น ผูกพันแล้ว และเจ้าของกด "จ่ายแล้ว" → เกิดจริง (FIN-2)
- [x] เงินเดือนไม่ปนกับเงินที่ต้องคืนอาจารย์สมหวัง — แสดงแยกกัน (FIN-5)
- [ ] ~~เงินเดือนที่จะถึงแสดงในกระแสเงินสด (FIN-9, E11-S08)~~ ยกไป E11-S08 (ดูบรรทัด "ข้อที่ยกไป E11-S08" ด้านล่าง) ไม่ใช่ขอบเขตสตอรี่นี้
- [x] เปลี่ยนจำนวนเงินมีผลตั้งแต่เดือนที่เลือก ไม่แก้เดือนที่จ่ายแล้ว

### ร่าง AC แบบทดสอบได้ (M3 2026-11-30 — ยังไม่ตกลง)

ของที่มีแล้วบน dev: ตรรกะเงินเดือนรายเดือนใน `src/core/finance/ledger.ts` (`salary_set`, `salary_amount_set`, `salary_paid`, `salary_unpaid` → `salaryEvents` สร้างเดือนจากกฎในเครื่อง) · **ยังไม่มีหน้าจอตั้งกฎ** วันนี้ "เงินเดือนผู้จัดการ" เป็นแค่หมวดในฟอร์มค่าใช้จ่าย (`docs/ux/screenshots/v2/m3/before/e11-s04-salary-as-expense.png`).
Mockup: `docs/ux/mockups/m3-e03-e11-spec.html` §E11-S04 · `docs/ux/screenshots/v2/m3/mockup/pB1..pB3.png`

- [x] **SAL-1** หน้า "เงินเดือนผู้จัดการ": จ่ายให้ใคร (คนบทบาทผู้จัดการ), เดือนละ (แป้นตัวเลขของแอป, ค่าเริ่มต้น 15,000), จ่ายทุกวันที่ (กระเบื้อง วันที่ 1 / วันที่ 15 / สิ้นเดือน), เริ่มเดือน (ค่าเริ่มต้น เดือนนี้), ใครจ่าย (ตัวเลือกเดิม) → บันทึกเป็น `salary_set` (pB1) — เทสต์: jest หน้าตั้งเงินเดือน (บันทึก `salary_set` ครบช่อง, ค่าเริ่มต้น 15,000 + เดือนนี้)
- [x] **SAL-2** ทุกเดือนตั้งแต่เดือนเริ่ม ถึงเดือนหน้า มีแถว "เงินเดือน {ชื่อ}" สถานะผูกพันแล้ว (กรอบเส้น) ในค่าใช้จ่ายทั้งหมด · แตะแถว → sheet "จ่ายแล้ว ฿ X" + วันที่จ่าย (ค่าเริ่มต้นวันนี้) → เกิดจริง (pB2, pB3) — เทสต์: vitest `ledger.test.ts` (เดือนจากกฎ เริ่มกลางปี ข้ามปี) + Playwright แตะแถว → จ่ายแล้ว พร้อมภาพจาก script
- [x] **SAL-3** เงินเดือนไม่ปนกับเงินที่ต้องคืนผู้จัดการ: ใครจ่าย = เงินสวน ไม่สร้างเงินที่ต้องคืน · ใครจ่าย = คน → ขึ้นหน้า ค้างใคร ตามกฎเดิม (FIN-3/FIN-4) — เทสต์: vitest: payer เงินสวน ไม่มีเงินที่ต้องคืน · payer คน → มี
- [x] **SAL-4** เปลี่ยนยอด "ตั้งแต่เดือนนี้" (`salary_amount_set`) ไม่แก้เดือนที่จ่ายแล้ว · ยกเลิก "จ่ายแล้ว" ได้ (`salary_unpaid`) — เทสต์: vitest: `salary_amount_set` ไม่แก้เดือนที่จ่ายแล้ว · `salary_unpaid` กลับเป็นผูกพันแล้ว · สองเครื่องกดจ่ายเดือนเดียวกัน → แถวเดียว
- [x] **SAL-5** ทุกหน้าในสตอรี่นี้พอดี 1 จอที่ 390×844 · ไม่มีอะไรถูกตัด · ป้ายอยู่บรรทัดเหนือกระเบื้อง — เทสต์: Playwright วัด scrollHeight/innerHeight ≤ 1.0 ที่ 390×844 + ตรวจล้นด้านข้าง

ข้อที่ยกไป E11-S08: แสดงในกระแสเงินสด (ข้อเดิม FIN-9) — ทำเมื่อมีหน้ากระแสเงินสด · E11-S08 ไปหลัง 1.0 ตามคำเจ้าของ `m3-scope` 2026-12-01 (ยกไว้ใน "คำตอบเจ้าของ" ด้านล่าง).

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E11-q-salary-mark-paid` 2026-12-01T04:49:56.704Z: "ก · (แนะนำ) กด "จ่ายแล้ว" เองทุกเดือน ตามร่าง — ตัวเลขตรงกับเงินที่ออกจริง"
  → เจ้าของกด "จ่ายแล้ว" เองทุกเดือน ตามร่าง (SAL-2) — แอปไม่ถือว่าจ่ายเอง
- `E11-q-salary-past-months` 2026-12-01T04:51:10.393Z: "ก · (แนะนำ) เริ่มเดือนที่ยังไม่ได้ลงเท่านั้น ถ้าเดือนนั้นมีรายการหมวดเงินเดือนอยู่แล้ว แอปเตือนและข้ามเดือนนั้น"
  → เปิดใช้แล้วเริ่มเฉพาะเดือนที่ยังไม่ได้ลง · เดือนที่มีรายการหมวดเงินเดือนอยู่แล้ว แอปเตือนและข้ามเดือนนั้น
- `m3-scope` 2026-12-01T04:17:36.658Z: "ก · (แนะนำ) E03-S04 โซน, E11-S06 ทริป, S07 เช่า/รายได้, S08 กระแสเงินสด, S12 พูดบันทึก → หลัง 1.0 · E11-S09 ยกเลิก · ย้าย Weight ไป S04 S05 S16 — 1.0 เร็วขึ้น"
  → ได้ Weight เพิ่ม (ดูบรรทัด Weight)
- `E11-q-salary-payer` 2026-11-30 ถาม · ตอบ 2026-12-01T13:30:11.342Z: "ก · (แนะนำ) ไม่ต้องคืน — ถือเป็นเงินสวนจ่าย ตามร่าง ยอดค้างไม่พอกทุกเดือน"
  → เงินเดือนผู้จัดการที่เจ้าของจ่ายจากเงินตัวเอง ไม่ต้องคืน — ถือเป็นเงินสวนจ่าย (SAL-3 ทาง "ใครจ่าย = เงินสวน") · ยอด "ค้างใคร" ไม่พอกทุกเดือน

- `E11-q-salary-paid-month-stays` 2026-12-02T01:34:17.547Z: "ก · (แนะนำ) เก็บเดือนที่จ่ายแล้วไว้ — เงินที่จ่ายไปแล้วไม่หาย (อาจเห็น 2 รายการ ให้คุณลบเอง)"
  → เดือนที่กฎ mark "จ่ายแล้ว" ยังแสดงเสมอ แม้มีรายการหมวดเงินเดือนที่ลงเองในเดือนเดียวกัน
- `E11-q-salary-skip-per-person` 2026-12-02T01:34:30.076Z: "ก · (แนะนำ) ข้ามเฉพาะผู้จัดการคนที่ลงเงินเดือนให้แล้ว"
  → ข้ามเดือนเฉพาะของผู้จัดการคนนั้น คนอื่นยังมีแถว
- `E11-q-salary-entry-recipient` 2026-12-02T02:23:47.552Z: "ก · (แนะนำ) หมวดเงินเดือนถาม "จ่ายให้ใคร" (เลือกผู้จัดการ) ใช้ช่องคนที่มีอยู่แล้ว · รายการเก่าที่ไม่มีชื่อ ข้ามเดือนนั้นของทุกคนเหมือนเดิม"
  → ฟอร์มหมวดเงินเดือนถาม "จ่ายให้ใคร" (ช่อง `worker` เดิม เฉพาะผู้จัดการ) · รายการเก่าไม่มีชื่อ ข้ามเดือนนั้นของทุกคน
- `E11-q-salary-change-from` 2026-12-02T01:35:31.655Z: "ก · (แนะนำ) ตั้งแต่เดือนของแถวที่แตะ และทุกเดือนหลังจากนั้น · เดือนที่จ่ายแล้วไม่เปลี่ยน"
  → เปลี่ยนยอดเงินเดือนมีผลตั้งแต่เดือนของแถวที่แตะเป็นต้นไป · เดือนที่จ่ายแล้วคงยอดที่จ่าย
- `E11-q-salary-due-eom` 2026-12-02T01:33:23.359Z (08:33 น.): "ก · (แนะนำ) มี "สิ้นเดือน" — ทำ PR เล็กแก้รูปแบบข้อมูล ให้คุณกด merge"
  → มีตัวเลือก "สิ้นเดือน" · PR เล็กแก้รูปแบบข้อมูล (critical: schema) เจ้าของกด merge เอง

## ข้อจำกัดที่รู้ (V1)

คำตอบเจ้าของ `E11-q-salary-edge-cases-v1` saved_at 2026-12-02T12:14:05.755Z คำต่อคำ: "ก · (แนะนำ) รุ่นแรกคงไว้แบบนี้ จดเป็นข้อจำกัดไว้ แก้หลัง V1 — เกิดยาก ไม่ทำให้ส่งรุ่นแรกช้า"

ทั้ง 3 กรณีเกิดได้ยาก ไม่มีข้อมูลหาย (ประวัติอยู่ครบ) แต่ยอดเงินบนจออาจไม่ตรง · แก้หลัง V1 · เทสต์ใน vitest `src/core/finance/plan.test.ts` describe "E11-S04 known limits (V1)" ล็อกพฤติกรรมตอนนี้ไว้ ถ้าจะเปลี่ยนต้องแก้เทสต์โดยตั้งใจ (แต่ละข้อแดงเมื่อลองเปลี่ยนพฤติกรรมนั้นใน `ledger.ts` แล้วเอาออก 2026-12-02)

1. **จดเงินเดือนเองแบบ "วางแผน"** (ยังไม่จ่าย) → แอปข้ามเงินเดือนอัตโนมัติของเดือนนั้นด้วย ยอดผูกพันเดือนนั้นจึงหายไป — เทสต์ "known limit V1: a typed salary that is only planned still skips the rule month…"
2. **แก้รายการ "ช่วยเหลือคนงาน" เป็น "เงินเดือน" ที่เครื่องหนึ่ง ขณะอีกเครื่องเปลี่ยนคนงานในรายการเดียวกัน** → รายการเงินเดือนติดชื่อคนงาน ไม่ใช่ผู้จัดการ ไม่ขึ้นขัดกัน และเดือนนั้นของผู้จัดการยังมีแถวจากกฎ (นับ 2 ครั้ง) — เทสต์ "known limit V1: aid → salary on one device and a new worker on another keep the worker…"
3. **2 เครื่องกด "จ่ายแล้ว" เดือนเดียวกันด้วยยอดต่างกัน** → แอปใช้รายการล่าสุดตามลำดับ id (head สุดท้าย) เอง ไม่ขึ้นป้าย "ขัดกัน" ให้เลือก (กรณีเครื่องหนึ่ง "จ่ายแล้ว" อีกเครื่อง "ยังไม่จ่าย" พร้อมกัน ใช้โค้ดเดียวกัน: head สุดท้ายชนะ · ไม่มีเทสต์แยก) — เทสต์ "known limit V1: two devices paying the same month at different amounts end on the later head, with no conflict shown"

## Offline / sync

- รายการรายเดือนสร้างจากกฎในเครื่อง (ไม่ใช่ event ซ้ำทุกเครื่อง) → ไม่เกิดรายการซ้ำเมื่อหลายเครื่อง sync
- "จ่ายแล้ว" เป็น event; กดซ้ำจากสองเครื่อง → นับครั้งเดียว

## Test plan

- [x] Unit: สร้างรายการรายเดือนจากกฎ (เริ่มกลางเดือน, เปลี่ยนจำนวน, ข้ามปี) — vitest `plan.test.ts` "each month up to next month…" (เริ่ม 2026-09 ถึงเดือนหน้า), "a new amount applies from the chosen month…", "dueEom: each month falls due…" (2027-01 ถึง 2028-02 ข้ามปี)
- [x] Offline: สองเครื่องกด "จ่ายแล้ว" เดือนเดียวกัน → รายการเดียว — vitest `plan.test.ts` "tapping paid on two devices counts once"

## คำถามเจ้าของ

ทีมเลือก (M3 2026-11-30, ไม่ถามเจ้าของ): วันจ่ายเลือกได้ในหน้าตั้งเงินเดือน (ค่าเริ่มต้นวันที่ 1) · เริ่มเดือนเลือกได้ ย้อนหลังได้ · เจ้าของจ่ายจากเงินตัวเอง = ใครจ่าย "เงินสวน" (ไม่เป็นเงินที่ต้องคืน) ถ้าจะให้สวนคืน เลือกคนเป็นผู้จ่าย (FIN-3/FIN-4 เดิม)

คำถามเดิม:

- จ่ายเงินเดือนวันที่เท่าไรของเดือน และเริ่มเดือนไหน (บันทึกย้อนหลังไหม)?
- เจ้าของจ่ายเงินเดือนเป็น "เงินที่ต้องคืนเจ้าของ" (FIN-4) ด้วยไหม?

## Verification

ปิดสตอรี่ 2026-12-02 (dev team 11, `chore/e11-s04-close-out`): แต่ละ AC กับเทสต์ที่มีอยู่จริงบน dev

- **SAL-1** jest `src/__tests__/v2-salary-setup.test.tsx` · Playwright `e2e/v2-money.spec.ts` "E11-S04 SAL-1" (ติ๊กแล้วใน PR 310)
- **SAL-2** vitest `src/core/finance/plan.test.ts` "each month up to next month is a committed salary expense; paid → actual" · Playwright "E11-S04 SAL-2: tap a salary month → pay sheet → จ่ายแล้ว…" offline · jest `v2-expenses.test.tsx` "salary month: tap the row → pay sheet"
- **SAL-3** vitest "paid by the owner: the farm owes the owner…" (ใครจ่าย = คน → มีเงินที่ต้องคืน แยกจากของผู้จัดการ) · vitest "paid from เงินสวน: a paid month is a farm cost, never money the farm owes back" (ใหม่ในปิดสตอรี่ ผ่านบนโค้ดเดิม เป็นตัวกัน: ถอด `FARM_FUNDS` ออกจากเงื่อนไขใน `ledger.ts` แล้วแดง)
- **SAL-4** vitest "a new amount applies from the chosen month and never rewrites a paid month" · Playwright "E11-S04 SAL-4" (ติ๊กแล้วใน PR 311)
- **SAL-5** Playwright วัด "ความสูงเนื้อหา ÷ ความสูงพื้นที่เลื่อน ≤ 0.9" (`fitRatio` ใน `e2e/v2-money.spec.ts`, ไม่เจอพื้นที่เลื่อน = ตก) ในหน้าตั้งเงินเดือน (SAL-1, เตือนข้ามเดือน), sheet จ่ายเงินเดือน (SAL-2), หน้าแก้ยอดใน sheet (SAL-4) และฟอร์มค่าใช้จ่ายหมวดเงินเดือน ("typed for one manager") · ทุกเทสต์ตรวจ `textFit` (ไม่มีอะไรถูกตัด) · หน้าที่มีกระเบื้องตรวจ `tileSpill` ด้วย
  - sheet ยืดตามเนื้อหาจนถึงเพดาน 85% ของจอ พื้นที่เลื่อนของ sheet จึงสูงเท่าเนื้อหาเสมอ (ได้ 1.0 ทุกครั้ง) · ใน sheet จึงวัดเนื้อหา ÷ พื้นที่เลื่อนเมื่อ sheet สูงถึงเพดาน
  - ค่าที่วัดได้ 2026-12-02 (390×844 web build ในเครื่อง): sheet จ่ายเงินเดือน 0.40 · หน้าแก้ยอด 0.33 · ฟอร์มหมวดเงินเดือน 0.89 (ใกล้เส้น 0.9)

## Dev notes

- 2026-12-02, dev team 10 (`feature/e11-s04-salary-due-eom`, owner answer `E11-q-salary-due-eom` above): **รูปแบบข้อมูล "สิ้นเดือน"**. `SalaryRule` gets an optional `dueEom?: true`; a month-end rule is saved as `dueDay: 28, dueEom: true`. `salaryDueDate(rule, month)` in `src/core/finance/ledger.ts` gives the month's last day (31 / 30 / 28, 29 in a leap year) when `dueEom` is set, else `dueDay` as before. No UI yet (the "สิ้นเดือน" tile is SAL-1).
  - **ทำไมเลือกแบบนี้ (ลีด 10 เลือก ก จากแบบที่ทีม 10 เสนอ):** แอปใช้ได้ออฟไลน์ จึงมีเครื่องที่ยังเป็นแอปรุ่นเก่าอยู่ได้ เครื่องรุ่นเก่าไม่รู้จัก `dueEom` จะข้ามไปใช้ `dueDay: 28` → แถวเงินเดือนขึ้นวันที่ 28 (เร็วกว่าสิ้นเดือนไม่เกิน 3 วัน) จำนวนเงินและสถานะจ่ายยังถูก พออัปเดตแอปก็เป็นสิ้นเดือนเอง เพราะวันที่คำนวณใหม่ทุกครั้ง ไม่ได้เก็บไว้ · ทางที่ไม่เลือก: `dueDay: 'eom'` ทำให้เครื่องรุ่นเก่าแสดง "2026-12-eom" เป็นข้อความดิบ เรียงผิด และตัวกรองช่วงวันที่ตัดแถวทิ้ง · `dueDay: 0` ได้ "2026-12-00" ซึ่งไม่ใช่วันจริง
  - กฎเก่า (`dueDay` 1–28 ไม่มี `dueEom`) คำนวณเหมือนเดิม ไม่ต้องย้ายข้อมูล
  - Tests (vitest, red first: no `dueEom` existed): `plan.test.ts` month-end dates 2027-01/02/04/12 and 2028-02, old rules 1/15/28 unchanged, a paid month keeps its paid date · `finance-sync.test.ts` the rule reaches phone B with `dueEom` and `dueDay` intact.
  - Left for SAL-1 (lead 10): the screen that writes the rule, and a test that a written rule's `dueDay` is always a number 1–28.
  - Seen, not touched (lead 10): `src/core/fixtures.ts` line 358 has a `salary_set` in an old shape (`worker`, `fromMonth`, `payDay`) that does not match `SalaryRule`.
- 2026-12-02, dev team 10 (`feature/e11-s04-salary-setup`, on top of the due-eom PR): **SAL-1 หน้าตั้งเงินเดือน** `/v2/salary` (`src/v2/money/salary-screen.tsx`, pB1). จ่ายให้ใคร: a row › to a page of managers only (`PayerPicker onlyRoles={['manager']}`, "+ คนอื่น" adds a manager); the only manager is picked for you, with several nobody is, and บันทึก stays off until one is. เดือนละ: MoneyField (the app's pad), 15,000. จ่ายทุกวันที่: tiles วันที่ 1 / 15 / สิ้นเดือน under their own label line; สิ้นเดือน saves `dueDay: 28, dueEom: true`. เริ่มเดือน: a sheet of month tiles, 3 a row (next month, this month, 11 back), this month picked; tapping the picked one closes it. ใครจ่าย: เงินสวน (owner answer `E11-q-salary-payer`), changeable on the payer page. Saves one `salary_set` (target `salary-…`) and goes back to the expense list, where this month and next show as committed rows.
  - **การเลือกของลีด ไม่ใช่คำของเจ้าของ** (lead 10, 2026-12-02): (1) ทางเข้า = เลือกหมวด "เงินเดือนผู้จัดการ" ตอนบันทึกค่าใช้จ่ายใหม่และยังไม่มีกฎ แอปพาไปหน้าตั้ง · มีกฎแล้วใช้ฟอร์มเดิม (2) เดือนเริ่ม = sheet กระเบื้องเดือน 3 ต่อแถว ค่าเริ่มต้นเดือนนี้ (3) แก้ยอด = SAL-4 ไม่อยู่ในหน้านี้ (4) คำเตือน "เดือนนี้มีรายการเงินเดือนแล้ว" (`E11-q-salary-past-months`) ใส่หลัง #292 merge
  - **การเลือกของลีด ไม่ใช่คำของเจ้าของ** (lead 10, review of PR 310, 2026-12-02): หน้าตั้งเงินเดือนมีลิงก์ขีดเส้นใต้ "ลงเป็นรายการเดียว ไม่ตั้งประจำ >" แตะแล้วกลับไปฟอร์มค่าใช้จ่ายใหม่ หมวดเงินเดือนผู้จัดการ แบบปกติ และไม่ถูกพาไปหน้าตั้งอีก (เลือกหมวดนี้ใหม่ในฟอร์มเดิมก็ไม่พาไป) · เหตุผลของลีด: เจ้าของพูดถึง "เงินเดือนที่ลงเอง" ไว้แล้ว ถ้าไม่มีทางนี้ ฟาร์มที่ยังไม่ตั้งกฎจะลงเงินเดือนเป็นรายการเดียวไม่ได้เลย · test: `v2-salary-setup.test.tsx` "a one-off salary instead" (2 ข้อ; ถอดเงื่อนไขในฟอร์มออก → แดง) · ภาพ `after/e11-s04-salary-setup.png`
  - Review of PR 310 B1: the offline money e2e used เงินเดือนผู้จัดการ as a sample category with no rule; it now uses อื่น ๆ, checks unchanged (lead 10 agreed). The fit check fails when it finds no scroll area (nit).
  - Known drift from pB1: the picked day tile is the app's navy fill (shared Style A, as on the aid form) where the mockup tints it; row pictures are FarmMate art (manager, calendar, coins) where the mockup draws line icons in tiles.
  - Two tests that picked เงินเดือนผู้จัดการ on a new expense as a sample category (`v2-money-icons`, `v2-numpad-money`) now seed a salary rule first (starting 2099-01, so no rows): with no rule the category opens the salary page. Their checks are unchanged.
  - Tests (jest, written first: the screen did not exist; the way-in and the recipient gate each fail when their code is taken out): `src/__tests__/v2-salary-setup.test.tsx` · Playwright `v2-money.spec.ts` "E11-S04 SAL-1" offline: the category opens the page, สิ้นเดือน, fits one 390×844 screen, nothing clipped, saved → this month's row dated on its last day.
- 2026-12-02, dev team 10 (PR 292 `feature/e11-s04-manager-salary`, taken over from team 9; owner answers `E11-q-salary-paid-month-stays`, `E11-q-salary-skip-per-person`, `E11-q-salary-entry-recipient` above): **ข้ามเดือนต่อคน**. A typed salary expense (category เงินเดือนผู้จัดการ) asks "จ่ายให้ใคร": managers only (`PayerPicker onlyRoles={['manager']}`), saved in the existing `worker` field. The rule skips a month only for the manager it was typed for (`takenMonths` keys `worker id or * | month`); one with no name skips that month for everyone, as before; a month the rule already marked paid still shows. A person picked for aid is cleared when the category changes, so a tapper is never saved as a salary recipient. No new field or event.
  - **การเลือกของลีด ไม่ใช่คำของเจ้าของ** (lead 10, 2026-12-02): ไม่บังคับเลือก "จ่ายให้ใคร" ก่อนบันทึก · รายการที่ไม่มีชื่อ = ข้ามเดือนนั้นของทุกคน ตามคำเจ้าของ
  - Tests: vitest `plan.test.ts` two managers (red on the old code), no name skips everyone (the old behaviour kept), paid month stays · jest `v2-salary-setup.test.tsx` "a typed salary names who it was for" (3; clearing on category change, taken out, fails one) · Playwright "E11-S04 salary typed for one manager skips only their month" offline.
  - Pictures: ก่อน `before/e11-s04-salary-entry.png` (ฟอร์มหมวดเงินเดือน ไม่ถามผู้รับ) · หลัง `after/e11-s04-salary-entry.png` ("จ่ายให้ใคร" เฉพาะผู้จัดการ ป้ายบรรทัดบน).
- 2026-12-02, dev team 10 (`feature/e11-s04-salary-taken-warning`, on PR 292; owner answer `E11-q-salary-past-months` 2026-12-01T04:51:10.393Z: "ก · (แนะนำ) เริ่มเดือนที่ยังไม่ได้ลงเท่านั้น ถ้าเดือนนั้นมีรายการหมวดเงินเดือนอยู่แล้ว แอปเตือนและข้ามเดือนนั้น"): **คำเตือนหน้าตั้งเงินเดือน**. Under the start-month card, one caption line in the warn colour says which months the rule will skip for the picked manager (`salaryMonthsTaken(events, recipient)` from the start month on; one with no name counts for everyone). บันทึก stays on.
  - **การเลือกของลีด ไม่ใช่คำของเจ้าของ** (lead 10, 2026-12-02): ข้อความมี 2 แบบ · เดือนเดียว "ข้าม ธ.ค. 2569 · ลงเงินเดือนไว้แล้ว" · 2 เดือนขึ้นไป "ข้าม 3 เดือนที่ลงเงินเดือนไว้แล้ว (ต.ค. – ธ.ค. 2569)" (เดือนแรกถึงเดือนสุดท้าย แม้ไม่ติดกัน; ข้ามปีเขียนปีทั้งสองข้าง) · ปีตาม era ของเครื่อง · ตำแหน่งใต้การ์ดเริ่มเดือน
  - Tests: jest `v2-salary-setup.test.tsx` "the setup page warns which months are skipped" (4; red first: no warning) · Playwright "E11-S04 setup page warns the month already entered is skipped" offline, fit ≤ 0.9 · picture `after/e11-s04-salary-skip.png`.
- PR due-eom: #308 merged by the owner 2026-12-02 (`de277ba`), after an independent review on `a106d3a`.
- เงื่อนไขไปขั้นถัดไป (PR SAL-1): CI เขียว → ผู้รีวิวอิสระผ่านที่ head → merge ตามกฎ (ไม่ critical)

- 2026-12-02, dev team 10 (`feature/e11-s04-salary-change`, owner answer `E11-q-salary-change-from` above): **SAL-4 เปลี่ยนเงินเดือนตั้งแต่เดือนนี้**. The pay sheet of an unpaid month has an underlined "เปลี่ยนเงินเดือนตั้งแต่เดือนนี้" (pB3). It turns the sheet into an edit view: "เดือนละ ตั้งแต่ <month>" on its own line, the app pad on that month's amount, "เดือนที่จ่ายแล้วไม่เปลี่ยน", ยกเลิก, and a pinned บันทึก (off while the amount is unchanged or 0). Saving writes the existing `salary_amount_set { fromMonth, amountSatang }` on the rule; no new event, no schema change. A paid month has no link (lead 10, as pB3).
  - **การเลือกของลีด ไม่ใช่คำของเจ้าของ** (lead 10, 2026-12-02): หน้าแก้ยอด (ม็อกอัพ pB3 วาดแค่ลิงก์) ทำจากชิ้นส่วนเดิมใน sheet เดิม · แถวที่จ่ายแล้วไม่มีลิงก์
  - Known drift from pB3: the link sits above the pinned pay button (the app pins sheet buttons at the bottom); the mockup draws it below.
  - Tests: jest `v2-expenses.test.tsx` the link and edit view write `salary_amount_set` from the row's month (red first: no link); ยกเลิก writes nothing; a paid month has no link · vitest `plan.test.ts` a middle-month change leaves earlier unpaid months; two phones changing the same month end on the same amount in any order (both pass on the existing logic: guards) · Playwright "E11-S04 SAL-4" offline: next month 18,000, this month 15,000.
  - Pictures: ก่อน `after/e11-s04-pay-sheet.png` (SAL-2, sheet without the link) · หลัง `after/e11-s04-pay-sheet-change-link.png`, `after/e11-s04-salary-change.png`.

## Code review

รีวิวอิสระต่อ PR (ความเห็นบน PR ระบุ session และ head ที่รีวิว):

- PR 308 (สิ้นเดือน) `session_01LA7pk6wz3D6FDc6svEdFFN` ที่ `a106d3a`
- PR 310 (SAL-1) `session_01LA7pk6wz3D6FDc6svEdFFN` รอบ 2 ที่ `bdef1db`
- PR 292 (ข้ามเดือนต่อคน) `session_01LA7pk9JeYeEBEjHoxGLJjq` ที่ `24730e8`, `4c38435` · `session_01LA7pk6wz3D6FDc6svEdFFN` ที่ `96672d8`
- PR 311 (SAL-4) `session_01LA7pk6wz3D6FDc6svEdFFN` รอบ 2 ที่ `60c222c`
- PR 313 (คำเตือนข้ามเดือน) `session_01LA7pk6wz3D6FDc6svEdFFN` รอบ 2 ที่ `c7d99b4`
- PR ปิดสตอรี่ (เทสต์ SAL-3, SAL-5 และเอกสารนี้): รอรีวิวอิสระ

## QA notes

- SAL-1: ก่อน `docs/ux/screenshots/v2/m3/before/e11-s04-salary-setup.png` (หมวดเงินเดือนในฟอร์มค่าใช้จ่าย ไม่มีหน้าตั้ง) · หลัง `after/e11-s04-salary-setup.png`, `after/e11-s04-salary-month-sheet.png`, `after/e11-s04-salary-row.png` — Playwright 390×844 web build · หน้าตั้งพอดี 1 จอ (scrollHeight/clientHeight ≤ 1), textFit และ tileSpill ว่าง
