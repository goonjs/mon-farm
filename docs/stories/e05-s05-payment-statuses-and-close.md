# Story E05-S05: สถานะการจ่ายแยกกัน + ปิดการขาย

Status: Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน) · ต่อจากคำเดียวกัน: "Except E05 S03 go after v1. Now the button to click as unmatch will just open a modal say please recheck bla bla" · ส่วนหน้าต่าง "ทวนอีกครั้ง" ของปุ่ม "ไม่ตรงกัน" รอคำตอบ `E05-q-diff-v1-scope`) · เดิม: Draft (AC ทีมเลือก: PRD SET-6/SALE-20/SALE-21, D-37, D-61, คำตอบเจ้าของ 2026-10-03 เรื่องขัดกัน + หน้าจ่ายเงินจริง (E05-S11) · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E05 spec 2026-11-30) · เดิม: Draft (คัดแยก 2026-11-30 (เจ้าของมอบให้ลีดคัดแยก 2026-11-30; รีวิว #268): ทำแล้วใน v2: ติ๊กจ่ายแยกต่อคน ยกเลิกได้ ปิดการขายได้โดยไม่ติ๊กครบ ติ๊กหลังปิดได้ · ยังเหลือ (รีวิว #268): เก็บ ใคร/เมื่อไร/เครื่องไหน ต่อการติ๊ก, แก้การขายที่ปิดแล้วจนยอดเปลี่ยนให้ติดธง, มี Conflict ค้างปิดการขายไม่ได้)
Weight: 2 (1 เดิม + 1 จาก E05-S03 ที่ไปหลัง 1.0 — ลีดเลือก 2026-12-01 ไม่ใช่เจ้าของเลือก: หน้าต่าง "ทวนอีกครั้ง" ของปุ่ม "ไม่ตรงกัน" ใน V1 อยู่ที่สตอรี่นี้)
เงื่อนไขไปขั้นถัดไป: Ready แล้ว 2026-12-01 → ทีม dev ทำแบบ TDD (เทสต์ก่อน แดงบนโค้ดเดิม) → ภาพ before/after + รีวิวอิสระ + CI เขียว · ใคร: ทีม dev · รอ: ทีม dev

## Context

- Epic: `docs/epics/e05-reconciliation-settlement.md`
- PRD: SET-6, SALE-20, SALE-21 · D-16, D-37
- แทน: S13 ส่วน `sale_closed` (ปุ่มปิดจากหน้าสรุปเงินที่ยังไม่ได้สร้าง)
- ขึ้นกับ: E05-S03, E05-S04; E04 story แก้การขาย Completed + เหตุผล (SALE-21)

## คำอธิบาย

แทนธง "Paid" อันเดียวด้วยสถานะแยกอิสระ: เงินสดแดง, เงินสดนัด, เจ้าของได้รับโอน,
ปิดการขาย ถ้าแก้การขายแล้วเงินเปลี่ยน สถานะที่กระทบถูกติดธงให้ตรวจใหม่

## Acceptance criteria

> ร่างใหม่ (E05 spec 2026-11-30) ข้อความ AC เดิมคงความหมาย เพิ่มที่อยู่เทสต์. หน้าจ่ายเงินคือ `src/v2/sale/closeout/pay-screen.tsx` (E05-S11) ตรรกะคือ `src/core/finance/payments.ts`. ไม่มีหน้าใหม่ จึงไม่มี mockup ใหม่

- [x] **PM-1** ติ๊กแยกกันได้: เงินสดของคนกรีดแต่ละคน · สวนได้รับเงินโอนแล้ว · สวนได้รับเงินสดคืนหนี้ (E05-S10) · และ "ปิดการขาย" แยกจากติ๊ก (SET-6) — เทสต์: `src/core/finance/payments.test.ts` 'separate payment statuses' · jest `src/__tests__/v2-closeout-pay.test.tsx` 'step bar, tally strip, แดง 5,938.00 …', 'its own tick "รับเงินสดคืนหนี้แล้ว · แดง"'
- [x] **PM-2** แต่ละติ๊กเก็บ ใคร/เมื่อไร/เครื่องไหน (จากซองของ event) และยกเลิกการติ๊กได้ (event ใหม่ ไม่ลบ); หน้าจอแสดงเวลาที่ติ๊ก — ทีมเลือก: ไม่แสดงชื่อคน/เครื่องบนจอ (ฟาร์มครอบครัว คนติ๊กคือเจ้าของเอง ใส่แล้วรก — phone-form-ux ข้อ 7) อยู่ใน log ครบ — เทสต์: `payments.test.ts` 'ticking keeps the amount it was ticked at, who, when and which phone', 'ticking again at the new amount clears the flag; unticking is a new event' · jest `v2-closeout-rules.test.tsx` 'after close the ticks still tick, untick and tick again' · jest ใหม่ใน `v2-closeout-pay.test.tsx` 'PM-2 a tick shows the time it was ticked'
- [ ] **PM-3** ยอดของคนที่ติ๊กแล้วเปลี่ยน (ยืนยันยอดใหม่ก่อนปิด, แก้การหักบนหน้าจ่าย "ไม่ได้หยิบ/หยิบไม่ครบ", หรือแก้การขายที่ปิดแล้วผ่าน E04-S11) → ติ๊กนั้นยังอยู่แต่ติดธง **"ต้องตรวจใหม่: เดิม X → ใหม่ Y"** เฉพาะคนนั้น (SALE-21) — ตอนนี้จอแสดงแค่ "ต้องตรวจใหม่" ไม่มียอดเดิม/ใหม่ (ทีมเลือก: ใช้ข้อความ `pay.recheck` ที่มีอยู่แล้ว) — เทสต์: `payments.test.ts` 'the amount changes after it was ticked … "ต้องตรวจใหม่" with old and new' (มีแล้ว) + jest ใหม่ใน `v2-closeout-pay.test.tsx` 'PM-3 แดง ticked at 5,938.00, then 5,000.00: only แดง shows เดิม 5,938.00 → ใหม่ 5,000.00'
- [x] **PM-4** "ปิดการขาย" = สถานะ Completed = จัดการครบแล้ว (SALE-20, D-37); ต้องมีราคา; ปิดได้โดยไม่ต้องติ๊กครบ; ติ๊กต่อได้หลังปิด — เทสต์: `src/core/sale-status.test.ts` 'completed needs a price first, and only from draft' · jest `v2-closeout-pay.test.tsx` 'SET-6: closing with unticked rows is allowed; it completes the sale and leaves for the home', 'ticks stay open after close; the close button is gone'
- [ ] **PM-5** ปิดการขายได้แม้สถานะตรวจกับคนซื้อเป็น "พบส่วนต่าง" (SET-3) — โค้ดไม่ได้ดูสถานะตรวจตอนปิดอยู่แล้ว ขาดเทสต์ — เทสต์: jest ใหม่ใน `v2-closeout-pay.test.tsx` 'PM-5 a sale with "พบส่วนต่าง" still closes'
- [ ] **PM-6** มีขัดกันค้างในเงินของการขายนี้ → ติ๊กและปิดการขายไม่ได้จนกว่าจะเลือก (E01-S11, คำตอบเจ้าของ 2026-10-03): มีแล้วสำหรับ ติ๊กขัดกัน (D-29) · หักหนี้ซ้ำจากสองเครื่อง · หักเกินส่วนแบ่ง (D-61); **ยังขาด** ขัดกันในข้อมูลการขายที่กระทบเงิน (ราคา เข่ง สถานะ — `blockingConflicts` ใน `src/core/conflicts.ts` มีแล้วแต่หน้าจ่ายไม่ได้ใช้) — ป้ายแดงบอกว่าขัดกันเรื่องอะไร และพาไปเลือก (หน้าเลือกของ E01-S11) — เทสต์: jest `v2-closeout-pay.test.tsx` 'banner, ticks off, close off', 'banner, the owner tick and close off' · `v2-closeout-double.test.tsx` 'the payment page locks แดง's tick, the owner's transfer tick and the close' (มีแล้ว) + jest ใหม่ 'PM-6 a price conflict on the sale log: banner, ticks off, close off'
- [ ] **PM-7** ช่องติ๊กและปุ่มปิดการขายใหญ่ กดได้ด้วยมือเดียว: เป้าแตะ ≥ 48 px ทุกอัน ไม่มีอะไรถูกตัดที่ 320/360/390 × S/M/L (NFR-4) — เทสต์: Playwright ใหม่ใน `e2e/v2-sale.spec.ts` หน้าจ่ายเงิน `smallTargets(page)` = [] และ `textFit(page)` = [] + ภาพจาก script
- หมายเหตุ M: การแก้การขายที่ปิดแล้ว (ใส่เหตุผล แล้วยอดเปลี่ยน) เป็นของ E04-S11; สตอรี่นี้แค่แสดงธง PM-3 เมื่อเกิด

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E05-q-tick-who` 2026-12-01T05:01:40.122Z: "ก · (แนะนำ) แสดงแค่เวลา แบบที่ทีมเลือก (หน้าจอไม่รก ชื่อเก็บไว้ในบันทึกแล้ว)"
  → ติ๊กแล้วหน้าจอแสดงแค่เวลา · ชื่อคนติ๊กเก็บในบันทึก (PM-2) ไม่แสดง
- `E05-q-recheck-after-change` 2026-12-01T04:25:33.975Z: "ก · (แนะนำ) ป้าย ต้องตรวจใหม่ ที่หน้าตรวจยอดและหน้าจ่ายเงิน และปิดการขายไม่ได้จนกว่าจะกดตรวจใหม่ (กันจ่ายเงินจากยอดที่คนรับซื้อยังไม่เห็น)"
  → ปิดการขายไม่ได้จนกว่าจะกดตรวจยอดใหม่ เมื่อมีป้าย "ต้องตรวจใหม่" (ดู E05-S03)
- `ac-epic-picks` 2026-12-01T13:26:38.141Z: "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7 / Except E05 S03 go after v1. Now the button to click as unmatch will just open a modal say please recheck bla bla"
  → V1: ปุ่ม "ไม่ตรงกัน" เปิดหน้าต่างบอกให้ทวนอีกครั้ง — งานนี้อยู่ในสตอรี่นี้ (ลีดเลือก) · ยังไม่เขียน AC ของหน้าต่าง รอ `E05-q-diff-v1-scope` (ถาม 2026-12-01T13:40Z ยังไม่ตอบ — เปิดค้าง)

## Offline / sync

- ทุกสถานะเป็น event ออฟไลน์ได้
- สองเครื่องติ๊กสถานะเดียวกัน → รวมได้ (ค่าเดียวกัน); ขัดกัน (ติ๊ก vs ยกเลิก) → Conflict

## Test plan

- [x] Unit: projection สถานะ + ธงตรวจใหม่เมื่อเงินเปลี่ยน (`payments.test.ts`)
- [x] Unit: merge สองเครื่องติ๊กพร้อมกัน / ขัดกัน (`payments.test.ts`)
- [ ] jest ใหม่ PM-2, PM-3, PM-5, PM-6 · Playwright ใหม่ PM-7 (ติ๊กแดง → แก้การหักแดง → ธงขึ้นเฉพาะแดง พร้อมเดิม/ใหม่) ภาพจาก script

## Verification

- [ ] Sandbox run:
- [ ] Screenshots (UI) — golden path:
- [ ] Screenshots (UI) — edge cases:

## Dev notes

## Code review

- Reviewer (agent/session แยก):
- Findings:
- Resolution:

## QA notes

## คำถามเจ้าของ

**คำตอบเจ้าของ (2026-10-03) — จาก mockup `docs/ux/mockups/flow-v1.html`:**
- ?13 "ปิดการขาย" → **= สถานะ Completed = จัดการครบทุกอย่างแล้ว** (D-37)
- หมายเหตุ: **การหักเงินจะเพิ่มก่อนปิดการขาย ใน epic ของตัวเอง** (หักค่าปุ๋ยอยู่ E06-S04; การหักเงินอื่น เช่น S29 ยังไม่มี epic) — ไม่อยู่ใน story นี้

## AC เดิม → อยู่ที่ไหน (คัดแยก 2026-11-30)

| AC เดิม | อยู่ที่ไหน |
|---|---|
| ติ๊กแยกต่อคน + เจ้าของ | E04-V2 ส่วน 4 'การจ่ายเงิน' |
| เก็บ ใคร/เมื่อไร/เครื่องไหน, ยกเลิกได้ | ยกเลิกได้: E04-V2 ส่วน 4 · **ยังเหลือ** ใคร/เมื่อไร/เครื่องไหน |
| แก้หลัง Completed ยอดเปลี่ยน → ติดธง | **ยังเหลือ** — ปิดแล้วแก้ไม่ได้ใน v2 (E04-S11) |
| ปิดการขาย = Completed | E04-V2 ส่วน 4 'ปิดการขายได้โดยไม่ต้องติ๊กครบ' |
| ปิดได้แม้ Difference found | ยังไม่ได้ตรวจ |
| มี Conflict ค้าง → ติ๊ก/ปิดไม่ได้ | **ยังเหลือ** — ไม่อยู่ใน V2 |
| ปุ่มใหญ่ มือเดียว (NFR-4) | `src/ui` (ไม่ได้วัด) |
