# Story E04-S11: สถานะการขาย Draft / Completed / Cancelled + แก้หลัง Completed

Status: Draft (AC ทีมเลือก: คำตอบเจ้าของ 2026-10-03 (ต้องมีราคา, เหตุผล 4 ข้อ), D-16, D-37, SALE-20/21, `src/core/sale-status.ts`, mockup e04-spec p11a–p11e · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E04 spec 2026-11-30) · เดิม: Draft
Weight: 0.8
เงื่อนไขไปขั้นถัดไป: ลีดอ่าน AC สเปก E04 แล้วตั้ง Ready · ลีด · รอลีด

## Context

- Epic: `docs/epics/e04-sale-weighing.md`
- PRD: SALE-20, SALE-21, SYNC-10, D-16
- แทนที่: S13 วงจรปิด/เปิดกอง-โซน-การขาย (`pile_closed`, `zone_closed`, `sale_closed`, `*_reopened`, `ReopenPrompt` พิมพ์เหตุผล + ยืนยัน 2 ครั้ง) — Decision log "ถูกแทนที่โดยไม่ต้องถาม"
- ขึ้นกับ: E04-S09, E01-S04 (Soft Delete); ธงสถานะการจ่ายเงินแสดงผลใน E05-S05

## คำอธิบาย

การขายมีสามสถานะทางธุรกิจ Completed แล้วยังแก้ได้ตรง ๆ ขอเหตุผลสั้น ๆ เฉพาะเมื่อตัวเลขเงินเปลี่ยน

## Acceptance criteria

- [ ] Draft → Completed หรือ Draft → Cancelled; Cancelled เก็บเข่งไว้แต่ไม่นับในยอดใด ๆ (SALE-20)
- [ ] Completed แก้ได้โดยเจ้าของคนใดก็ได้ ไม่ต้อง "เปิดใหม่" (SALE-21, D-16)
- [ ] การแก้ที่เปลี่ยนเงิน (ยอดคนกรีด ส่วนแบ่งเจ้าของ ยอดรวม) → ขอเหตุผลสั้น ๆ (เลือกหรือพิมพ์) และติดธงสถานะการจ่ายเงินที่กระทบให้ตรวจใหม่ (SALE-21)
- [ ] การแก้ที่ไม่เปลี่ยนเงิน (เช่น หมายเหตุ) ไม่ถามเหตุผล
- [ ] ลบแบบกู้คืนได้ / กู้คืน การขายได้ ต่างจาก Cancelled (SYNC-10)
- [ ] เอาการปิด/เปิดกองและโซน และ `ReopenPrompt` ออก

## AC สเปก E04 (2026-11-30) — เทียบกับแอปจริงบน dev

ของที่มีแล้ว: core `src/core/sale-status.ts` (Draft / Completed / Cancelled, Completed ต้องมีราคา, `isMoneyChange`, `MONEY_REASONS`, `paymentRecheck`) · หน้าจ่ายเงินปิดการขาย = Completed (`src/v2/sale/closeout/pay-screen.tsx`) · ลบการขาย (soft delete) จากเมนู ⋯ · การขายที่ Cancelled ไม่ขึ้นเป็นการขายที่เปิดอยู่ (`src/core/home.ts`) · v1 (`ReopenPrompt` ฯลฯ) ถูกลบไปกับ D-83 แล้ว · ยังไม่มีบนจอ: ยกเลิกการขาย และการแก้หลังปิด (การขายที่ปิดแล้วอ่านอย่างเดียว เปิดแล้วไปหน้าจ่ายเงิน — ภาพ `docs/ux/screenshots/v2/e04-spec/before/b11-closed-sale-opens.png`) · mockup: `docs/ux/mockups/e04-spec.html` `#s11` → `docs/ux/screenshots/v2/e04-spec/mockup/p11a.png` … `p11e.png`

**ทำแล้ว (มีเทสต์อยู่แล้ว)**

- [x] **ST-0a** Completed ได้เมื่อมีราคาเท่านั้น (คำตอบเจ้าของ 2026-10-03) และ "ปิดการขาย" บนหน้าจ่ายเงิน = Completed (D-37) — เทสต์: `src/core/sale-status.test.ts` "completed needs a price first…", `e2e/v2-sale.spec.ts` "E15-S07 prep → start → … close lands on home"
- [x] **ST-0b** Cancelled ≠ ลบ: Cancelled ยังอยู่ในรายการแต่ไม่นับในยอดข้ามการขาย; ลบ = กู้คืนได้ — เทสต์: `sale-status.test.ts` "cancelled is not soft delete…", `src/core/soft-delete.test.ts`, `v2-sale-gate.test.tsx` "a cancelled sale is not open…"
- [x] **ST-0c** ไม่มีการปิด/เปิดกองและโซน และไม่มี `ReopenPrompt` บน v2 — เทสต์: ไม่มีหน้าจอ v2 ใดเขียน `pile_closed`/`zone_closed` (grep ใน `src/v2` = 0 ตอน 2026-11-30) · หมายเหตุ M: เพิ่มเทสต์กันถอยใน `v2-sale-weigh.test.tsx` ว่าไม่มี testID `reopen-*`

**ยังเหลือ**

- [ ] **ST-1** การขายที่ยังไม่ปิด: เมนู ⋯ มี "ยกเลิกการขายนี้" (บรรทัดย่อย "ขายไม่สำเร็จ · เข่งยังอยู่ ไม่นับเข้ายอด") แยกจาก "ลบการขายนี้" (ลงผิด · กู้คืนได้) → แผ่นยืนยันบอกจำนวนเข่ง/กก. → เขียน `sale_status_set: cancelled` · หลังยกเลิก: รายการการขายแสดงป้าย "ยกเลิก" ไม่นับเข้ายอดรวม นับเข่งต่อไม่ได้ หนี้ที่หักไว้ในการขายนั้นกลับเป็นยอดค้าง (เหมือนการลบ) — ทีมเลือกที่วางและคำ (ตาม SALE-20 + D-65 คำว่า "ลบ"/"กู้คืนได้") — mockup `p11a`, `p11b` — เทสต์: jest `src/__tests__/v2-sale-status.test.tsx` (ใหม่); `v2-sale-list.test.tsx` เพิ่มป้าย "ยกเลิก"; Playwright ภาพจาก script
- [ ] **ST-2** การขายที่ปิดแล้ว: หน้าจ่ายเงินมีแถว "แก้การขายนี้ ›" (ทั้งแถวแตะได้) → เปิดรายการเข่งที่แก้ได้ (E04-S09 UV-1…UV-4) และแก้ราคาได้ · ไม่ต้อง "เปิดการขายใหม่" และไม่มีการกดค้างนับเข่งเพิ่มหรือบันทึกย้อนหลังหลังปิด — ทีมเลือก (ตาม D-16 และ E04-S26 AT-4 ที่กันบันทึกย้อนหลังเมื่อเริ่มจ่ายเงินแล้ว) — mockup `p11c` — เทสต์: jest `v2-sale-status.test.tsx`; คง `v2-sale-review.test.tsx` "#2 a closed sale is read-only" สำหรับการนับ
- [ ] **ST-3** การแก้หลังปิดที่ `isMoneyChange` เป็นจริง (น้ำหนัก ยกเลิกเข่ง ราคา) → ก่อนบันทึก แผ่น "ทำไมถึงแก้" แสดงเงินเดิม → ใหม่ ต่อคนกรีดยางและ Σ ยอดขาย แล้วให้เลือก ชั่งผิด / ราคาผิด / ผู้ซื้อแจ้งยอดต่าง / อื่นๆ (พิมพ์) (คำตอบเจ้าของ 2026-10-03) ปุ่ม "บันทึกการแก้" กดได้เมื่อเลือกแล้ว · เขียนการแก้ + `money_edit` (เหตุผล + event ที่แก้) · การแก้ที่ไม่เปลี่ยนเงิน (หมายเหตุ) ไม่ถาม — mockup `p11d` — เทสต์: jest `v2-sale-status.test.tsx`; Vitest `sale-status.test.ts` (มี "what changes money…" แล้ว)
- [ ] **ST-4** หลัง `money_edit`: ติ๊กจ่ายเงินของคนที่ยอดเปลี่ยนขึ้น "ต้องตรวจใหม่" (ไอคอน + คำ) พร้อมยอดใหม่ และแถบบนบอก "แก้<อะไร>แล้ว <วันที่> · <เหตุผล>"; คนที่ยอดไม่เปลี่ยนไม่ติดธง — mockup `p11e` — เทสต์: jest `src/__tests__/v2-closeout-pay.test.tsx` เพิ่มกรณี; Vitest `sale-status.test.ts` `paymentRecheck`
- [ ] **ST-5** เครื่องหนึ่ง Completed อีกเครื่อง Cancelled (หรือแก้เงินซ้อนบนฐานเดียวกัน) → หลังรวม ขึ้น "ขัดกัน" ให้เจ้าของเลือก ไม่ใช้ last-write-wins (SYNC-4) — เทสต์: Vitest `src/core/sale-status.test.ts` เพิ่มกรณีสองเครื่องด้วย `LogBuilder.on('dev-B')`
- [ ] **ST-6** ทุกอย่างทำออฟไลน์ได้ รีโหลดแล้วยังอยู่ — เทสต์: Playwright `e2e/v2-sale.spec.ts` เทสต์ใหม่ "closed sale → แก้ราคา → เหตุผล → ต้องตรวจใหม่ (offline)" + ภาพจาก script เทียบ mockup

หมายเหตุ M: ใครแก้ได้ — แอปยังไม่มีบทบาท/สิทธิ์ ทุกคนในกลุ่มแก้ได้ (SALE-21 "เจ้าของคนใดก็ได้") ไม่ต้องทำหน้าสิทธิ์

## Offline / sync

- เปลี่ยนสถานะ/แก้ออฟไลน์ได้ Pending Sync
- เครื่องหนึ่ง Completed อีกเครื่อง Cancelled พร้อมกัน → Conflict ให้เจ้าของเลือก (SYNC-4)

## Test plan

- [ ] Vitest: Cancelled ไม่เข้ายอด; ตรวจว่า "เงินเปลี่ยน" ถูก (แก้น้ำหนัก/ราคา = ใช่, หมายเหตุ = ไม่); Soft Delete ≠ Cancelled
- [ ] jest-expo: ขอเหตุผลเฉพาะเมื่อเงินเปลี่ยน
- [ ] Playwright: Completed → แก้น้ำหนักเข่ง → ใส่เหตุผล → ธงขึ้น

## Verification

## Dev notes

## Code review

## QA notes

## คำถามเจ้าของ

- รายการเหตุผลสำเร็จรูปสำหรับแก้เงิน (เช่น "ชั่งผิด", "ผู้ซื้อแจ้งยอดต่าง", "ราคาผิด") — ขอรายการที่ต้องการ
- Completed ทำได้เมื่อไหร่: (a) ทุกเมื่อ · (b) ต้องมีราคาก่อน

**คำตอบเจ้าของ (2026-10-03):**
- Completed → **ต้องมีราคาก่อน**
- เหตุผลแก้เงินสำเร็จรูป: **ชั่งผิด / ราคาผิด / ผู้ซื้อแจ้งยอดต่าง / อื่นๆ (พิมพ์)**

**คำตอบเจ้าของ (2026-10-03) — จาก mockup `docs/ux/mockups/flow-v1.html`:**
- ?13 "ปิดการขาย" ในหน้าสรุปเงิน (E05-S05) = เปลี่ยนเป็น **Completed** (D-37)
