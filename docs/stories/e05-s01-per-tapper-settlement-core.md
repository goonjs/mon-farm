# Story E05-S01: คำนวณสรุปเงินรายคนกรีด (core)

Status: Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน) · ต่อจากคำเดียวกัน: "Except E05 S03 go after v1. Now the button to click as unmatch will just open a modal say please recheck bla bla") · เดิม: Draft (AC ทีมเลือก: PRD SET-1/MD-8/D-12 + โค้ดจริง `src/core/point-settle.ts` · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E05 spec 2026-11-30) · เดิม: Draft (คัดแยก 2026-11-30 (เจ้าของมอบให้ลีดคัดแยก 2026-11-30; รีวิว #268): ทำแล้วใน v2: ยอดทุกระดับ, ส่วนแบ่ง ณ วันขาย, ผลรวมตรงสตางค์, Cancelled ไม่นับ, ไม่มีราคาไม่สรุป · ยังเหลือ: เข่ง void (ยังไม่มี void, E04-S09), เอา `zone_contract_set`/`perZone` ออกจาก `settle()` (ยังอยู่ใน `src/core/settle.ts`))
Weight: 1
เงื่อนไขไปขั้นถัดไป: Ready แล้ว 2026-12-01 → ทีม dev ทำแบบ TDD (เทสต์ก่อน แดงบนโค้ดเดิม) → ภาพ before/after + รีวิวอิสระ + CI เขียว · ใคร: ทีม dev · รอ: ทีม dev

## Context

- Epic: `docs/epics/e05-reconciliation-settlement.md`
- PRD: SET-1, SET-4, MD-8, NFR-3 · D-12
- แทน: S4 (`src/core/settle.ts` แบบรายโซน), S15 (สัญญารายโซน) ฝั่งการคำนวณ
- ขึ้นกับ: E03 story ส่วนแบ่งรายคนกรีดมีช่วงเวลา (MD-8); E04 story เข่ง/เลขเข่งต่อเนื่อง (event เข่งรายคนกรีด)

## คำอธิบาย

เขียน `settle()` ใหม่ให้รวมยอด เข่ง → จุดชั่ง → คนกรีด → สวน → การขาย และแบ่งเงิน
ตามส่วนแบ่ง **รายคนกรีด** ที่มีผล ณ วันขาย แทนสัญญารายโซน ยังไม่ปัดเศษเป็นบาท
(อยู่ E05-S02) และยังไม่หักปุ๋ย (อยู่ E06-S04)

## Acceptance criteria

> ร่างใหม่ (E05 spec 2026-11-30): การขาย v2 ชั่งที่ "จุดชั่ง" แล้วคิดเงินต่อคนกรีดด้วย `settlePoints()` (`src/core/point-settle.ts`) แทน `settle()` แบบโซน ซึ่งเหลือไว้ให้ log การขายเก่า (แบบกอง) อ่านได้เท่านั้น ทีมเลือกไม่รื้อ `settle()`/`perZone` (ชื่อชนิดข้อมูลภายใน เจ้าของไม่เห็น และ log เก่าต้องเปิดได้ — `settle.test.ts` 'a log written before `basis` was removed') แต่ให้การขายแบบจุดไม่แตะสัญญารายโซนเลย (D-12)

- [x] **SC-1** กก. รวม จำนวนเข่ง และยอดเงิน = ราคา × กก. คิดได้ทุกระดับ เข่ง → จุดชั่ง → คนกรีด → การขาย (SET-1) — เทสต์: `src/core/point-settle.test.ts` 'matches the mockup to the satang' · `src/core/totals.test.ts` · `src/core/sale-points.test.ts`
- [x] **SC-2** ส่วนแบ่งเจ้าของ/คนกรีดใช้ค่าที่มีผล ณ วันขาย (MD-8); ไม่ได้ตั้ง = 50/50 — เทสต์: `src/core/point-settle.test.ts` 'uses the share in force on the sale day (MD-8)', 'a share starting after the sale day does not apply' · `src/core/master.test.ts` (shareOn ไม่ได้ตั้ง = 50/50 `isDefault`)
- [x] **SC-3** เงินของคนกรีดทุกคน + ส่วนสวน = ยอดการขายพอดีทุกสตางค์ (คิดยอดต่อคนก่อน แล้วรวม ไม่เกลี่ยจากยอดรวมกลับลง) — เทสต์: `src/core/point-settle.test.ts` 'locks every money figure of the mockup sale, to the satang (E06-S07)' · `src/core/finance/closeout.fuzz.test.ts`
- [x] **SC-4** เข่งที่ถูกเอาออก (void/ย้อนกลับ) และการขายที่ยกเลิก (Cancelled) ไม่นับเป็นเงิน (SALE-20) — เทสต์: `src/core/point-settle.test.ts` 'voided baskets do not count' · `src/core/sale-status.test.ts` 'cancelled is not soft delete … counts in no totals' · jest `src/__tests__/v2-closeout-rules.test.tsx` 'a voided basket is not in the weight, the baskets or the amounts' · หมายเหตุ M: ปุ่มเอาเข่งออก/ยกเลิกการขายอยู่ E04-S09/E04-S11 ไม่ใช่สตอรี่นี้
- [x] **SC-5** ไม่มีราคา หรือมีจุดที่ชั่งแล้วแต่ยังไม่มีคนกรีดในวันขาย → ไม่สรุปเงิน ไม่เดา (D-63) — เทสต์: `src/core/point-settle.test.ts` 'refuses without a price', 'refuses while a weighed point has no tapper on the sale day (D-63)'
  - หมายเหตุ 2026-12-02 (ข้อความ AC ไม่เปลี่ยน): "ยังไม่มีคนกรีด → ไม่สรุป" ต้องยอมให้กรณีเลือกผู้รับผลประโยชน์แทนคนกรีดแล้ว — เจ้าของตอบ `answers/E03-q-no-tapper-beneficiary` saved_at 2026-12-01T04:28:59.642Z คำต่อคำ: "ก · (แนะนำ) ได้แค่ส่วนของคนกรีดแบบ 50/50 เหมือนปกติ ส่วนของสวนเป็นของสวน · ถ้าเลือกเจ้าของสวน ทั้งหมดเป็นของสวน" · งานนี้อยู่ใน E03-S05 (ยังไม่พบใน `src` ตาม Status ของ E03-S05) · SC-5 ยังปฏิเสธเมื่อยังไม่ได้เลือกผู้รับ
- [ ] **SC-6** การขายแบบจุดไม่อ่าน `zone_contract_set` และ `basis` (D-12): มีเหตุการณ์สัญญารายโซนอยู่ใน log ก็ได้ผลเท่าเดิม — เทสต์: vitest ใหม่ใน `src/core/point-settle.test.ts` 'a zone contract in the log does not change a point sale' (ทีมเลือก: ตามเหตุผลข้างบน)
- [ ] **SC-7** มีฟังก์ชันบริสุทธิ์ `tapperDerivation(settlement, tapperId, …)` คืนขั้นคำนวณของคนกรีด 1 คนเป็นบรรทัด: จุด (ชื่อ · เข่ง · กก.) → × ราคา = ยอด → × ส่วนแบ่ง% = ส่วนแบ่ง → หักหนี้ → ปัดเศษ → เงินสด; ทุกบรรทัดบวกลบแล้วตรงกับ `useSaleMoney` ทุกสตางค์ (ใช้ในหน้าที่มาของ E05-S04 ST-5) — เทสต์: vitest ใหม่ `src/core/finance/derivation.test.ts` (ตัวอย่าง mockup: แดง 350 กก. × 52.50 = 18,375.00 × 50% = 9,187.50 − 0 + 0.50 = 9,188.00) (ทีมเลือก: SET-1 "ตรวจด้วยมือได้" + E05-S04)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E05-q-tapper-money-source` 2026-12-01T05:01:28.876Z: "ก · (แนะนำ) มี แตะชื่อหรือเงินสดเปิดแผ่นนี้ แถวหักหนี้ยังเปิดหักหนี้เหมือนเดิม"
  → ที่มาของเงินทีละขั้น ใช้ข้อมูลจากการคิดเงินรายคน (ดู E05-S04 ST-5)

## Offline / sync

- Pure function บน event log ทำงานออฟไลน์ได้เต็มที่; ผลลัพธ์ไม่ถูกเก็บ คำนวณใหม่ได้เสมอ
- เข่งจากหลายเครื่องที่ sync เข้ามาทีหลัง → ยอดเปลี่ยนตามอัตโนมัติ

## Test plan

- [x] Unit: ตัวอย่าง mockup คำนวณมือตรงทุกสตางค์ (`point-settle.test.ts`)
- [x] Unit: ส่วนแบ่งเปลี่ยนกลางปี → ใช้ค่าตามวันขาย (`point-settle.test.ts`)
- [x] Unit: เปอร์เซ็นต์ที่หารไม่ลงตัว เจ้าของ + คนกรีด = ยอดพอดี (`settle.test.ts` 'closes even at a split percentage that cannot divide evenly'; `closeout.fuzz.test.ts`)
- [x] Unit: ไม่มีราคา → error ชัดเจน (`point-settle.test.ts`)
- [ ] Unit ใหม่: SC-6, SC-7 (ดูข้างบน)

## Verification

- [ ] Sandbox run:
- [ ] Screenshots (UI): ไม่มี — logic อย่างเดียว (หน้าจอที่ใช้ SC-7 อยู่ E05-S04)

## Dev notes

## Code review

- Reviewer (agent/session แยก):
- Findings:
- Resolution:

## QA notes

## AC เดิม → อยู่ที่ไหน (คัดแยก 2026-11-30)

| AC เดิม | อยู่ที่ไหน |
|---|---|
| ยอด กก./เข่ง/เงิน ทุกระดับ (SET-1) | E04-V2 ส่วน 4 'ยอดที่คำนวณได้ทั้งหมด' · `src/core/point-settle.ts` |
| ส่วนแบ่ง MD-8 ณ วันขาย; ไม่มี = 50/50 | E04-V2 ส่วน 4 'ส่วนแบ่งตามคนกรีดยาง ณ วันขาย' |
| ผลรวมรายคนเท่ายอดขายทุกสตางค์ | E04-V2 ส่วน 4 'เทียบยอด' |
| เข่ง void และการขาย Cancelled ไม่นับ | Cancelled: `src/core/sale-status.ts` · **ยังเหลือ** void (ยังไม่มี void — E04-S09) |
| ไม่มีราคา → ไม่สรุป | E04-V2 ส่วน 4 'ไม่มีราคา → ใส่ราคาก่อน' |
| เอา zone_contract_set / basis / perZone ออกจาก settle() | **ยังเหลือ** — ยังอยู่ใน `src/core/settle.ts` (v2 ใช้ `point-settle.ts` แทน) |
