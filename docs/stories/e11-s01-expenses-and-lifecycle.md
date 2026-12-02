# Story E11-S01: ค่าใช้จ่ายและวงจร Actual / Committed / Planned

Status: Review (ค) — ใบเสร็จ/รูปไปหลัง V1 (เจ้าของ 2026-12-02, quote kept) · เหลือ: อ้างเทสต์ฟิลด์แยก (FIN-1 ส่วน V1), NFR-5 และเทสต์ 2 เครื่อง รอ #253 (เจ้าของตอบ `answers/E11-q-receipt-photo-v1` saved_at 2026-12-02T02:24:13.372Z คำต่อคำ: "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)") · เดิม: Review (ค) ต้องเขียนโค้ดเพิ่ม: ช่องใบเสร็จ/รูป ในฟอร์มค่าใช้จ่าย (AC ฟิลด์แยก) ยังไม่มีใน `src/v2/money/expense-form-screen.tsx` บน dev f7b42ac; AC เกิดจริง/ผูกพัน/วางแผน = ทึบ/กรอบ/เส้นประ มีโค้ด `stageCard` แต่ยังไม่มีเทสต์ · เดิม: Review (สร้างใน #79 `89ad883` 2026-10-10 · หน้าเงิน v2 บน dev · AC agreed by owner 2026-10-03 · คัดแยก 2026-11-30 ขาด: รีวิวอิสระเทียบ AC, ติ๊ก AC, ทดสอบ 2 เครื่อง (sync เงินรอ E01-S28 รอบ 2 #253))
Weight: 1.00 (0.53 + 0.47 จาก E11-S16 ที่ไปหลัง 1.0 · ลีด 10 2026-12-02)

## Context

- Epic: `docs/epics/e11-finance.md`
- PRD: FIN-1, FIN-2, SYNC-9, SYNC-10, SYNC-12, NFR-3, NFR-5 · D-55, D-62, D-65
- ขึ้นกับ: E01 (event log + sync), E03-S02 (สวน)
- ใช้ป้ายจาก E01-S15 (สถานะข้อมูลรายฟิลด์ SYNC-12)
- ลำดับแรก (D-55) — ต่อด้วย E11-S02 แล้ว E11-S03 (D-62)

## คำอธิบาย

บันทึกค่าใช้จ่ายของสวนแบบแยกฟิลด์ (หมวด, สวน, วงจร) และเลื่อนวงจร
วางแผน → ผูกพันแล้ว → เกิดจริง ได้ เป็นฐานของทุก story ใน E11

## Acceptance criteria

- [ ] ค่าใช้จ่ายมีฟิลด์แยกกัน: รายการ, หมวด, สวน (ไม่บังคับ), จำนวนเงิน, วันที่, วงจร, หมายเหตุ, ใบเสร็จ/รูป — ไม่รวมเป็นฟิลด์เดียว (FIN-1)
  **ส่วน "ใบเสร็จ/รูป" ย้ายไปหลัง V1** — เจ้าของตอบ `answers/E11-q-receipt-photo-v1` saved_at 2026-12-02T02:24:13.372Z คำต่อคำ: "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)" · V1: จดเรื่องใบเสร็จในช่องหมายเหตุแทน · ฟิลด์อื่นในข้อนี้ยังอยู่ใน V1 (ข้อ AC นี้ไม่ลบ)
- [x] ฟอร์ม **บังคับแค่จำนวนเงิน + วันที่**; ฟิลด์อื่นว่างได้ (D-62) — ✓ `src/core/finance/ledger.ts` + ledger.test "form needs only amount + date; stage defaults to actual"; v2-expenses.test "saves with only the amount" on dev f7b42ac; #79
- [x] วงจร 3 แบบ: เกิดจริง · ผูกพันแล้ว · วางแผน; **ค่าเริ่มต้น = เกิดจริง**; เลื่อนวงจรได้โดยเก็บประวัติ (FIN-2, SYNC-9, D-62) — ✓ ledger.test "form needs only amount + date; stage defaults to actual", "moving stage keeps history" on dev f7b42ac
- [x] รายการ **วางแผน** ใส่จำนวนเงินเป็น **"ไม่ทราบ"** ได้ (ไม่นับเป็น 0 เงียบ ๆ); เลื่อนเป็น ผูกพันแล้ว/เกิดจริง ต้องใส่จำนวนเงิน (D-62, SYNC-12) — ✓ ledger.test "planned may have an unknown amount; committed/actual may not", "planned→actual with unknown amount is refused"; v2-expenses.test "refuses committed without an amount; planned may be unknown" on dev f7b42ac
- [x] หมวดตั้งต้น: ปุ๋ย · ค่าแรง · น้ำมันตัดหญ้า · ยาฆ่าหญ้า · เดินทาง · เงินเดือนผู้จัดการ · ช่วยเหลือคนงาน · ซ่อมแซม/อุปกรณ์ · อื่น ๆ — แก้ชื่อ/เพิ่มได้ (D-62) — ✓ ledger.test "default categories are the nine from D-62, renamable and extendable"; v2-expenses.test "adds a category from the form" on dev f7b42ac
- [x] ยอด "เกิดจริง" ไม่รวมรายการ วางแผน เด็ดขาด (FIN-2) — ✓ ledger.test "totals per stage: planned never enters actual; unknown planned is counted, not zero" on dev f7b42ac
- [x] ค่าใช้จ่าย "ผูกพันแล้ว" เป็นส่วนหนึ่งของการ์ด "รายการที่ต้องจ่าย" บนหน้าแรก (ร่วมกับเงินที่สวนต้องคืน — E11-S02; ตัวการ์ดอยู่ E13-S01) (D-65) — ✓ ledger.test ""to pay" card = remaining owed back + committed expenses"; การ์ด `mod-payables` ใน `src/v2/home-screen.tsx` on dev f7b42ac
- [x] แสดงผล: เกิดจริง = ทึบ, ผูกพันแล้ว = มีกรอบ, วางแผน = กรอบเส้นประ ทุกแบบมีป้ายคำ (design-system §12.9 ข้อ 9); วันที่แสดง พ.ศ. แตะสลับได้ (D-65)
- [x] เงินเก็บเป็นสตางค์จำนวนเต็ม; ลบแบบกู้คืนได้ (NFR-3, SYNC-10) — ✓ ledger.test "money must be whole satang, never a float or negative", "soft delete hides from totals and restore brings it back" on dev f7b42ac
- [ ] ข้อมูลการเงินเห็นเฉพาะสมาชิกกลุ่ม (NFR-5)
  หมายเหตุ M1: ข้อมูลเงินยังไม่ sync (E01-S28 รอบ 1: "a money write stays local", e2e/v2-money.spec.ts) — ตรวจได้เมื่อ sync เงินรอบ 2 (#253) เสร็จ
- [x] ตัวกรองรายการค่าใช้จ่าย: วงจร · หมวด · สวน · เดือน; chip วางเรียงเต็มแถวก่อนขึ้นแถวใหม่ (ไม่ตกบรรทัดทั้งที่ด้านขวายังมีที่) (F4) (D-74) — ✓ ledger.test "filters (F4, F7) › by stage, category, property, month"; v2-expenses.test "filters: four E boxes 2 by 2" on dev f7b42ac
- [x] ทางเข้า "ค่าใช้จ่ายทั้งหมด" อยู่ทั้งในเมนู ☰ และหน้าหลัก (F5) (D-74) — ✓ `src/v2/home-screen.tsx` (การ์ด `expenses` บนหน้าหลัก และรายการ `expenses` ในเมนู); v2-home.test `mod-expenses` on dev f7b42ac
- [x] ตัวกรอง "ยังไม่บันทึกผู้จ่าย" + bulk ใส่ผู้จ่ายทีเดียวหลายรายการ (F7) (D-74) — ✓ ledger.test ""no payer recorded""; v2-expenses.test "bulk-sets the payer on expenses with none" on dev f7b42ac
- [x] ตัวกรอง "ยังไม่ชำระคืนผู้จ่าย" → กรองผู้จ่ายเพิ่มอีกชั้น → bulk บันทึกชำระคืน ใส่ยอดได้ (คืนไม่เต็มจำนวน ตัดยอดเก่าสุดก่อน — D-67, E11-S03) (F7) (D-74) — ✓ ledger.test ""not yet repaid to payer", narrowed by payer"; v2-expenses.test "one amount over two debts, oldest first" on dev f7b42ac

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E11-q-receipt-photo` 2026-12-01T07:01:30.891Z: "ก · (แนะนำ) ทำหลังรุ่นแรก พร้อมกับการส่งรูปขึ้นระบบ — ไม่ให้รูปติดอยู่เครื่องเดียว"
  → ช่องรูปใบเสร็จในฟอร์มค่าใช้จ่ายย้ายไปหลังรุ่นแรก ทำพร้อมการส่งรูปขึ้นระบบ (E01-S12) · ไม่ขวาง story นี้ก่อน 1.0 · ที่ยังขาดก่อน Done: เทสต์ `stageCard` (ทึบ/กรอบ/เส้นประ) รีวิวอิสระ และ 2 เครื่อง

## Offline / sync

- บันทึก/แก้/เลื่อนวงจรได้ออฟไลน์ → sync อัตโนมัติ
- แก้จำนวนเงินหรือวงจรของรายการเดียวกันซ้อนกัน → Conflict ไม่ทับเงียบ (SYNC-4, D-30)
- รูปใบเสร็จเก็บในเครื่องได้; อัปโหลดรออัปเกรด Blaze (D-48, E01-S12)

## Test plan

- [x] Unit: ยอดรวมแยกตามวงจร — Planned ไม่เข้ายอดเกิดจริง; Planned "ไม่ทราบ" ไม่ถูกนับเป็น 0 — ✓ `src/core/finance/ledger.test.ts` "totals per stage: planned never enters actual; unknown planned is counted, not zero" on dev
- [x] Unit: เลื่อนวงจรเก็บประวัติ; เลื่อน Planned ที่ไม่ทราบจำนวน → ต้องใส่จำนวนก่อน; จำนวนเงินเป็นสตางค์ ไม่มี float — ✓ `src/core/finance/ledger.test.ts` "moving stage keeps history; planned→actual with unknown amount is refused" + "money must be whole satang, never a float or negative" on dev
- [x] Component: ฟอร์มบันทึกได้ด้วยจำนวนเงิน + วันที่เท่านั้น, วงจรเริ่มต้นเกิดจริง, หมวดตั้งต้นครบ + เพิ่มหมวด — ✓ `src/__tests__/v2-expenses.test.tsx` "saves with only the amount (today, เกิดจริง) …" + "adds a category from the form" on dev
- [ ] Offline: สองเครื่องแก้จำนวนเงินรายการเดียวกัน → Conflict

## คำถามเจ้าของ

- หมวดค่าใช้จ่ายเริ่มต้นมีอะไรบ้าง? (หรือเริ่มว่าง แล้วเพิ่มเองตอนใช้)

**คำตอบเจ้าของ (2026-10-03) (D-62, D-65):**
- หมวดตั้งต้น → **จาก PRD** (ปุ๋ย ค่าแรง น้ำมันตัดหญ้า ยาฆ่าหญ้า เดินทาง เงินเดือนผู้จัดการ ช่วยเหลือคนงาน ซ่อมแซม/อุปกรณ์ อื่น ๆ) แก้/เพิ่มได้
- ฟอร์มบังคับแค่ **จำนวนเงิน + วันที่**; วงจรเริ่มต้น = **เกิดจริง**; รายการวางแผนใส่เงิน **"ไม่ทราบ"** ได้
- การ์ด "รายการที่ต้องจ่าย" = เงินที่สวนต้องคืน + ค่าใช้จ่ายที่ผูกพันแล้ว

## Verification

## Dev notes

- 2026-12-02, dev team 9 (`feature/e11-s01-stage-card-test`): the stage part of AC "แสดงผล" is now tested in `src/__tests__/v2-expense-stage.test.tsx` (expense list rows: เกิดจริง = filled, no edge · ผูกพันแล้ว = solid outline on white · วางแผน = dashed outline · each with its word · the three never look alike). The code was already right, so the tests pass on dev; two mutations of `stageCard` (swap dashed to committed, drop the actual fill) each fail them.
- ~~The AC line stays unticked~~ (fixed since, see below): its date half ("วันที่แสดง พ.ศ. แตะสลับได้", D-65; app-wide era switch in device settings, D-74 F14) is not met in the list. `Day` in `src/v2/money/pieces.tsx` calls `formatDate(iso)` without the era, so expense dates stay พ.ศ. when the switch is set to ค.ศ. Raised to the lead; not fixed here.
- 2026-12-02, dev team 10 (`chore/e11-s01-era-display`): AC "แสดงผล" ticked. The date half was done in #303 (`3aad367`: every v2 money date passes the device era). Checked the farm pages too: `thaiDayInput` (`src/core/master.ts`) keeps a d/m/พ.ศ. string in state only and is never shown; the area date (สวน), the share start (ส่วนแบ่ง) and the plan start (จุดชั่ง) show through DateField → `formatDate(value, era)`, and `parseThaiDay(thaiDayInput(iso))` gives the same day back. Lead 10 chose not to change it (YAGNI). Guard test `src/__tests__/v2-farm-dates-era.test.tsx` (3 pages in ค.ศ.): passes on dev, fails on all 3 when DateField is forced to พ.ศ. The e2e "expense dates follow the device era" seeds the payer as เงินสวน, so its picture no longer reads "ผู้จ่าย:" with nothing after it.

## Code review

- ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`, merge `4ff8f8e`) และ #55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)

## QA notes
