# Story E11-S05: เงินช่วยเหลือพิเศษคนงาน

Status: Done (AID-1..AID-5: #298, #299, #300 · ผู้รับต้องเลือกก่อนบันทึก ตามคำตอบเจ้าของ `E11-q-aid-recipient-required` แดชบอร์ด 2026-12-02 08:36: "ก · (แนะนำ) ต้องเลือก "ให้ใคร" ก่อน ปุ่มบันทึกจึงจะกดได้ · ยอดในหน้ารวมต่อคนครบเสมอ") · เดิม: In Progress · Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน)) · เดิม: Draft (AC ทีมเลือก: ให้เปล่าเสมอ เงินยืมใช้บัญชีหนี้คนงาน E06-S03 ที่มีแล้ว · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด "ถามเจ้าของให้น้อยที่สุด" · รอลีดตั้ง Ready — M3 2026-11-30)
Weight: 1.41 (0.53 เดิม + 0.88 จาก E11-S06/S07/S08/S09/S12 ตาม `answers/m3-scope` 2026-12-01 "ย้าย Weight ไป S04 S05 S16")

## Context

- Epic: `docs/epics/e11-finance.md`
- PRD: FIN-1, FIN-3, FIN-6
- ขึ้นกับ: E11-S01, E11-S02, E03 (คน: คนกรีด), E05 (ส่วนแบ่งการขาย — เพื่อแยกให้ชัด)

## คำอธิบาย

บันทึกเงินที่ให้คนงานนอกเหนือส่วนแบ่งการขาย 50% เช่น ช่วยเหลืออุบัติเหตุ
ไม่ปนกับสรุปเงินของการขาย

## Acceptance criteria

- [x] บันทึกการจ่ายพิเศษ: คนงาน (ต้องเลือกก่อนบันทึก), ประเภท (ช่วยเหลืออุบัติเหตุ, ช่วยเหลือทั่วไป, อาหาร/ของ, อื่น ๆ), จำนวน, วันที่, ผู้จ่าย, หมายเหตุ (FIN-6)
- [x] ไม่หักหรือเพิ่มในสรุปเงินของการขาย (E05) และไม่เปลี่ยนส่วนแบ่ง 50% (FIN-6)
- [x] ผู้จ่ายที่ไม่ใช่เงินของสวน → สร้างเงินที่ต้องคืนตาม E11-S02 (FIN-4)
- [x] ดูรายการจ่ายพิเศษต่อคนงานและรวมตามช่วงเวลาได้

### ร่าง AC แบบทดสอบได้ (M3 2026-11-30 — ยังไม่ตกลง)

ของที่มีแล้วบน dev (#79): หมวด "ช่วยเหลือคนงาน" ในฟอร์มค่าใช้จ่าย มีช่อง คนงานที่ได้รับ + ประเภท และ `aidByWorker` ใน `src/core/finance/plan.ts` · ปัญหาที่เห็นบนแอปจริง (`docs/ux/screenshots/v2/m3/before/e11-s05-aid-form.png`): ตัวเลือกคนมี "เงินสวน" ปนอยู่ · ประเภทเป็นช่องติ๊กแบบเลือกหลายอัน · ยังไม่มีหน้ารวมต่อคน.
Mockup: `docs/ux/mockups/m3-e03-e11-spec.html` §E11-S05 · `docs/ux/screenshots/v2/m3/mockup/pC1..pC2.png`

- [x] **AID-1** เลือกหมวด "ช่วยเหลือคนงาน" แล้วมี "ให้ใคร" (คนงาน/คนกรีดยางเท่านั้น ไม่มี "เงินสวน", + คนอื่น) และ "เรื่องอะไร" กระเบื้องเลือกได้ 1 อย่าง: อุบัติเหตุ / ช่วยทั่วไป / อาหาร / ของ / อื่น ๆ (pC1) — เทสต์: jest ฟอร์มค่าใช้จ่ายหมวดช่วยเหลือคนงาน (ไม่มี "เงินสวน" ในตัวเลือกคน, เรื่องเลือกได้ 1 อย่าง)
- [x] **AID-2** ไม่หักหรือเพิ่มในสรุปเงินของการขาย (E05) ส่วนแบ่งคนกรีดยางเท่าเดิม (เทสต์ใน core) — เทสต์: vitest: บันทึกช่วยเหลือแล้วสรุปเงินการขาย (closeout) เท่าเดิม
- [x] **AID-3** ใครจ่ายไปก่อน = คน → เงินที่ต้องคืนตาม E11-S02 (FIN-4) — เทสต์: vitest `ledger.test.ts`: ผู้จ่ายเป็นคน → มีเงินที่ต้องคืน
- [x] **AID-4** หน้า "ช่วยเหลือคนงาน" รวมต่อคน ช่วง เดือนนี้ / ปีนี้ / ทั้งหมด · บรรทัดละคน · Σ รวมบรรทัดของตัวเอง · แตะคน → รายการของคนนั้น (pC2, กฎบรรทัดสรุป) — เทสต์: vitest `plan.test.ts` (`aidByWorker` ตามช่วง) + Playwright หน้ารวมต่อคน พร้อมภาพจาก script
- [x] **AID-5** เงินช่วยเหลือเป็นการให้เปล่าเสมอ ถ้าเป็นเงินยืม ให้บันทึกที่บัญชีหนี้คนงาน (E06-S03) ไม่ใช่ที่นี่ (ทีมเลือก ตาม E06-S03 บัญชีหนี้คนงานมีแล้ว) — เทสต์: jest: ไม่มีตัวเลือก "ยืม" ในฟอร์มนี้

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E11-q-aid-gift-or-loan` 2026-12-01T04:51:23.423Z: "ก · (แนะนำ) ให้เปล่าเสมอ เงินยืมลงบัญชีหนี้คนงาน — ใช้หน้าที่มีอยู่แล้ว"
  → เงินช่วยเหลือเป็นการให้เปล่าเสมอ · เงินยืมลงบัญชีหนี้คนงานที่มีอยู่แล้ว (ตรงกับ AC ทีมเลือก)
- `m3-scope` 2026-12-01T04:17:36.658Z: "ก · (แนะนำ) E03-S04 โซน, E11-S06 ทริป, S07 เช่า/รายได้, S08 กระแสเงินสด, S12 พูดบันทึก → หลัง 1.0 · E11-S09 ยกเลิก · ย้าย Weight ไป S04 S05 S16 — 1.0 เร็วขึ้น"
  → ได้ Weight เพิ่ม (ดูบรรทัด Weight)

## Offline / sync

- บันทึกได้ออฟไลน์ → sync อัตโนมัติ; แก้จำนวนซ้อนกัน → Conflict

## Test plan

- [x] Unit: จ่ายพิเศษไม่กระทบยอดสรุปเงินของการขาย
- [x] Unit: ผู้จ่ายเป็นอาจารย์สมหวัง → มีเงินที่ต้องคืน

## คำถามเจ้าของ

- เงินช่วยเหลือพิเศษเป็นการให้เปล่าเสมอ หรือบางครั้งเป็นเงินยืมที่คนงานต้องคืน? (ถ้ายืม ต้องมี story เพิ่ม)

## Verification

## Dev notes

- PR 1 (`feature/e11-s05-aid-form`, dev team 9, 2026-12-01): AID-1 + AID-5. `PayerPicker` gets `workersOnly`: people with role `worker` or `tapper` only, no "เงินสวน", plain Style A tiles 3 to a row; a person added there gets role `worker`. Kind tiles are Style A pick-one with pC1's words; labels "ให้ใคร" / "เรื่องอะไร"; the note reads "ให้เปล่า ไม่หักจากส่วนแบ่งวันขาย"; the section moved above "ใครจ่ายไปก่อน" as in pC1. No event or field change (`aidKind` keeps its four values).
- Known drift from pC1: a picked tile is navy fill (the app's shared Style A, E01-S25), where the mockup draws a light tint; pC1 also leaves out the category tiles, which stay on the real form.
- Tests: jest `v2-expenses.test.tsx` (3 aid cases, red on dev first) · Playwright `v2-money.spec.ts` "E11-S05 AID-1" offline, screenshot `docs/ux/screenshots/v2/m3/after/e11-s05-aid-form.png`.
- PR 2 (#299, `feature/e11-s05-aid-worker-page`, merged 2026-12-02): AID-4 page `/v2/aid` (pC2): เดือนนี้ / ปีนี้ / ทั้งหมด, one row per worker, Σ on its own line, tap a worker for their items, an item opens its expense; the way in is a row on the expense list filtered to ช่วยเหลือคนงาน. `aidRange` / `aidOfWorker` in `plan.ts`; rows and Σ count only aid already given (stage actual): planned or committed aid is not paid yet (review B1; a bug fix per FIN-6 and SYNC-12, lead 10). AID-2 and AID-3 needed no code: worker aid makes no worker debt and has no share, and a person who paid first is owed it back (tests in `plan.test.ts`).
- PR 3 (#300, `feature/e11-s05-aid-header`, merged 2026-12-02): the form names the category under its title (pC1) and AID-3 is also tested in `ledger.test.ts`, as the test plan names it.
- This PR (`docs/e11-s05-close-out`): ticks AID-2/3/4 and adds the N3 test (a worker's items show that worker's picture by role) and the PR 300 review N2 test (another category shows no subtitle).
- Was open: aid saved with no recipient was left out of the per-worker page. Owner answered `E11-q-aid-recipient-required` (2026-12-02 08:36) ก: "ต้องเลือก "ให้ใคร" ก่อน ปุ่มบันทึกจึงจะกดได้".
- PR 5 (`feature/e11-s05-aid-recipient-required`, dev team 10): บันทึก stays off on the aid category until "ให้ใคร" is picked (no warning text, the button is the gate, summary-lines §3). An old aid row with no recipient must get one before it can be saved again. Tests: jest `v2-expenses.test.tsx` (red on dev first: save was enabled) · Playwright `v2-money.spec.ts` "E11-S05 AID-1" asserts disabled, then enabled after picking. Also the review nit: the N3 test in `v2-aid-page.test.tsx` deletes the rows it seeded.

## Code review

## QA notes

- ไม่เลือกผู้รับ: ก่อน `docs/ux/screenshots/v2/m3/before/e11-s05-aid-no-recipient.png` (ปุ่มบันทึกกดได้) · หลัง `docs/ux/screenshots/v2/m3/after/e11-s05-aid-no-recipient.png` (ปุ่มบันทึกปิด) — ภาพจาก Playwright 390×844 บน web build จริง
