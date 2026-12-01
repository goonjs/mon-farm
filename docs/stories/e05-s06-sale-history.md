# Story E05-S06: รายการการขายย้อนหลัง + รายละเอียด

Status: Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน) · ต่อจากคำเดียวกัน: "Except E05 S03 go after v1. Now the button to click as unmatch will just open a modal say please recheck bla bla") · เดิม: Draft (AC ทีมเลือก: PRD SET-7/SALE-20/SYNC-10, หน้า "การขายทั้งหมด" จริง (mockup v1.1.0 หน้า 4, D-78) + summary-lines · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E05 spec 2026-11-30) · เดิม: Draft
Weight: 1
เงื่อนไขไปขั้นถัดไป: Ready แล้ว 2026-12-01 → ทีม dev ทำแบบ TDD (เทสต์ก่อน แดงบนโค้ดเดิม) → ภาพ before/after + รีวิวอิสระ + CI เขียว · ใคร: ทีม dev · รอ: ทีม dev

## Context

- Epic: `docs/epics/e05-reconciliation-settlement.md`
- PRD: SET-7, SALE-20, SYNC-3, SYNC-10
- ต่อยอด: S17 (รายการการขายหน้าแรก)
- ขึ้นกับ: E05-S04, E05-S05; E01 story สถานะ sync รายบันทึก

## คำอธิบาย

รายการการขายทั้งหมด ใหม่สุดก่อน แต่ละแถวบอกสถานะ แตะเข้าไปเห็นรายละเอียด
ครบตาม SET-7

## Acceptance criteria

> ร่างใหม่ (E05 spec 2026-11-30). มีแล้ว: หน้า `/v2/sales` (`src/v2/sale/sales-screen.tsx`, `src/core/sale-list.ts`) ใหม่สุดก่อน แถวมี วันที่ (แตะสลับ พ.ศ./ค.ศ.) คนรับซื้อยาง จำนวนเข่ง กก. สถานะ กำลังชั่ง/ปิดแล้ว และ กก. ต่อคนกรีด (D-78); การขายที่ลบซ่อนจากรายการ; `src/core/finance/history.ts` มียอดเงิน/ส่วนสวน ต่อการขายแต่หน้าไม่ได้ใช้. ขาด: เงิน สถานะตรวจ สถานะจ่าย ยกเลิก กู้คืน และ "ข้อมูลการขาย" ครบ SET-7 (ภาพ `docs/ux/screenshots/v2/e05-spec/before/s06-sale-list.png`). Mockup: `docs/ux/mockups/e05-spec.html` หน้า 6–8 (PNG `pM6–pM8.png`)

- [ ] **SH-1** แต่ละแถว: วันที่ · คนรับซื้อยาง · กก. (และ กก. ต่อคนกรีดเหมือนเดิม) · **ยอดเงินแบบย่อ** (≤ 4 หลัก k/m หน่วยเด่น `CompactMoney`; ยังไม่มีราคา → "ยังไม่มีราคา") · ชิป **สถานะการขาย** (กำลังชั่ง / ปิดแล้ว / ยกเลิก) · ชิป **ตรวจกับคนซื้อ** (ตรงกัน / พบส่วนต่าง / ต้องตรวจใหม่; รอตรวจ = ไม่มีชิป) · ชิป **การจ่าย** ("จ่ายแล้ว n/N" นับเฉพาะช่องที่มีเงินจริง หรือ "จ่ายครบ"; ยังไม่ยืนยันยอด = ไม่มีชิป) · ชิป **"ขัดกัน"** เฉพาะเมื่อมี (สถานะซิงก์อื่นอยู่ที่ป้ายหัวจอ) (mockup หน้า 6) (ทีมเลือก: summary-lines ข้อ 1; สถานะซิงก์ต่อแถวตาม comment ใน `sales-screen.tsx` — แสดงเฉพาะ "ขัดกัน") — เทสต์: jest ใหม่ใน `src/__tests__/v2-sale-list.test.tsx` 'SH-1 a row shows ฿ 28.88k, ตรงกัน and จ่ายแล้ว 1/3; an unpriced sale says ยังไม่มีราคา' · vitest ใหม่ใน `src/core/sale-list.test.ts` (เงินจาก `summarizeSale`, n/N จาก `paymentStatus`) · `src/core/finance/history.test.ts` (มีแล้ว: ไม่มีราคา → ไม่มียอด)
- [x] **SH-2a** ใหม่สุดก่อน; แตะการขายที่ยังเปิด → กลับไปนับที่จุดล่าสุด; แตะการขายที่ปิดแล้ว → หน้าจ่ายเงินของการขายนั้น — เทสต์: jest `v2-sale-list.test.tsx` 'lists sales newest first with each tapper's kg and the state; tapping opens the sale' · `src/core/sale-list.test.ts` 'newest first …'
- [ ] **SH-2** รายละเอียดครบ SET-7: หน้าจ่ายเงินของการขายที่ปิดแล้วมีเงินสดรายคน ยอดโอนสวน ปัดเศษ การหักหนี้และหนี้คงเหลืออยู่แล้ว (E05-S10/S11); เพิ่มแถว **"ข้อมูลการขาย ›"** เปิดแผ่น: วันที่ + เวลาเริ่ม · คนรับซื้อยาง · ที่ขาย · ราคา/กก. · น้ำหนัก + จำนวนเข่ง · ยอดเงิน · กฎส่วนแบ่งต่อคน · ตรวจกับคนซื้อ (+ เหตุผลถ้าพบส่วนต่าง) · ปัดเศษ (ตัวเลขเต็ม) (mockup หน้า 8) · หมายเหตุ M: "สื่อ" ใน SET-7 — การขาย v2 ยังไม่มีที่แนบรูป/เสียง จึงไม่มีแถวนี้จนกว่าจะมีที่บันทึก (ทีมเลือก: ไม่วาดช่องว่าง) — เทสต์: jest ใหม่ใน `src/__tests__/v2-closeout-pay.test.tsx` 'SH-2 a closed sale: ข้อมูลการขาย lists date, start time, buyer, place, price, kg, baskets, amount, shares, check, rounding'
- [ ] **SH-3** การขายที่ยกเลิก (Cancelled) อยู่กลุ่มแยก "ยกเลิกแล้ว · ไม่นับรวมยอด" ใต้รายการปกติ มีชิป "ยกเลิก" และไม่นับในยอดรวมใด ๆ (SALE-20) · ปุ่มยกเลิกการขายเป็นของ E04-S11 — เทสต์: jest ใหม่ใน `v2-sale-list.test.tsx` 'SH-3 a cancelled sale (seeded sale_status_set cancelled) sits under ยกเลิกแล้ว' · `src/core/sale-status.test.ts` 'cancelled is not soft delete …' (มีแล้ว)
- [ ] **SH-4** การขายที่ลบ (Soft Delete) ซ่อนจากรายการปกติ (มีแล้ว); ท้ายรายการมีลิงก์ขีดเส้นใต้ "การขายที่ลบ N รายการ" → หน้าเต็มรายการที่ลบ (ทั้งแถวแตะได้ ›) → แผ่นยืนยัน "กู้คืนการขาย <วันที่>?" ปุ่ม "กู้คืน" เขียน event `restore` ของการขาย (SYNC-10); กู้แล้วกลับเข้ารายการเหมือนเดิม (mockup หน้า 6–7) (ทีมเลือก: phone-form-ux ข้อ 11–12) — เทสต์: `src/core/soft-delete.test.ts` (delete/restore ตามลำดับ fold มีแล้ว) · `src/core/sale-list.test.ts` 'leaves out deleted sales …' (มีแล้ว) + jest ใหม่ 'SH-4 deleted link → page → กู้คืน writes restore; the row is back' + Playwright ใหม่ใน `e2e/v2-sale.spec.ts` (ลบจากเมนู ⋯ → กู้คืน ออฟไลน์) ภาพจาก script
- [ ] **SH-5** ไม่มีอะไรถูกตัดหรือ "…" ที่ 320/360/390 × ตัวอักษร S/M/L (ชิปขึ้นบรรทัดใหม่ได้); เป้าแตะ ≥ 48 — เทสต์: Playwright ใหม่ `e2e/v2-sale.spec.ts` `textFit(page)` = [] และ `smallTargets(page)` = [] บนหน้ารายการที่มี 4 สถานะ

## Offline / sync

- รายการอ่านจาก log ในเครื่อง ใช้ออฟไลน์ได้; การขายจากเครื่องอื่นปรากฏหลัง sync

## Test plan

- [ ] jest ใหม่: แถวและรายละเอียดจาก fixture หลายสถานะ (SH-1, SH-2, SH-3, SH-4)
- [ ] Playwright ใหม่: Cancelled / Soft Delete / กู้คืน + fit (SH-4, SH-5) ภาพจาก script

## Verification

- [ ] Sandbox run:
- [ ] Screenshots (UI) — golden path: (ก่อนทำ: `docs/ux/screenshots/v2/e05-spec/before/s06-sale-list.png`)
- [ ] Screenshots (UI) — edge cases:

## Dev notes

## Code review

- Reviewer (agent/session แยก):
- Findings:
- Resolution:

## QA notes

## คำถามเจ้าของ

**คำตอบเจ้าของ (2026-10-03) — จาก mockup `docs/ux/mockups/flow-v1.html`:**
- ?4 รายการการขายทั้งหมด → **เป็นหน้าแยก; ตอนนี้เข้าจากหน้าแรก "ดูการขายทั้งหมด"** (หน้าแรกจะออกแบบใหม่ E13-S01)
