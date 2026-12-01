# Story E05-S04: หน้าสรุปเงิน คนกรีด + เจ้าของ

Status: Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน) · ต่อจากคำเดียวกัน: "Except E05 S03 go after v1. Now the button to click as unmatch will just open a modal say please recheck bla bla") · เดิม: Draft (AC ทีมเลือก: PRD SET-4, D-60, D-72/D-85 แก้ 2026-10-31 + หน้าสรุปจ่ายจริง (E05-S11 Done #130) · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E05 spec 2026-11-30) · เดิม: Draft (คัดแยก 2026-11-30 (เจ้าของมอบให้ลีดคัดแยก 2026-11-30; รีวิว #268): ทำแล้วใน v2/E05-S11: การ์ดคนกรีด การ์ดเจ้าของ เงินสดเด่นไม่ติดลบ เทียบยอด หักหนี้ (E06-S04) · ยังเหลือ: แตะตัวเลขแล้วเห็นขั้นตอนคำนวณถึงจุด/เข่ง)
Weight: 1
เงื่อนไขไปขั้นถัดไป: Ready แล้ว 2026-12-01 → ทีม dev ทำแบบ TDD (เทสต์ก่อน แดงบนโค้ดเดิม) → ภาพ before/after + รีวิวอิสระ + CI เขียว · ใคร: ทีม dev · รอ: ทีม dev

## Context

- Epic: `docs/epics/e05-reconciliation-settlement.md`
- PRD: SET-4, SET-5, FERT-6 · NFR-1 (แนวตั้ง, ไทยเท่านั้น) · D-60, D-72
- แทน: S14 (หน้าสรุปเงิน), S18 (การ์ดรายคนงาน) และฟอร์มหักเงิน S29 บนหน้านี้
- ขึ้นกับ: E05-S01, E05-S02; บรรทัดหักหนี้ (หนี้ทุกประเภท — D-54) เติมโดย E06-S04

## คำอธิบาย

หน้าสรุปเงินใหม่ แนวตั้ง: การ์ดต่อคนกรีด (แดง, นัด แยกกัน) และการ์ดเจ้าของ
ทุกตัวเลขเปิดดูขั้นตอนคำนวณได้

## Acceptance criteria

> ร่างใหม่ (E05 spec 2026-11-30). หน้าสรุปเงินคือ "สรุปจ่ายเงิน" ของ E05-S11 (`src/v2/sale/closeout/summary-screen.tsx`) ซึ่งเจ้าของอนุมัติหน้า A1–A13 แล้ว (D-85 แก้ 2026-10-31) — ไม่วาดใหม่ เหลือเรื่องเดียว: แตะการ์ดคนกรีดแล้วเห็นว่าตัวเลขมาจากไหนถึงจุด/เข่ง. Mockup: `docs/ux/mockups/e05-spec.html` หน้า 5 (PNG `docs/ux/screenshots/v2/e05-spec/mockup/pM5.png`) · ภาพจริงก่อนทำ `docs/ux/screenshots/v2/e05-spec/before/s04-summary.png`

- [x] **ST-1** การ์ดต่อคนกรีด: ชื่อ, ส่วนแบ่ง, หักหนี้ (↘), ปัดเศษ, **เงินสดที่ต้องจ่าย** ตัวใหญ่สุด เรียงตามลำดับคิด (D-60); น้ำหนักและยอดขายอยู่ในแถบ "ขายวันนี้" → "รายละเอียดการขาย" (D-85 แก้) — เทสต์: jest `src/__tests__/v2-closeout-summary.test.tsx` 'shows the sale strip, the debt card, the owed card, one card per tapper, the cash card and the tally bar' · Playwright `e2e/v2-sale.spec.ts` 'the story example at 390×844 (E05-S11)'
- [x] **ST-2** ส่วนสวน: ส่วนของสวนจากแต่ละคน รวม และ **ยอดโอนเข้าบัญชีสวน** (ส่วนสวน − ปัด + คืนหนี้ที่มากับยอดโอน); บัญชีปลายทางไม่บังคับ (D-38, E05-S07) — เทสต์: jest `src/__tests__/v2-closeout-pay.test.tsx` 'the transfer 22,937.00 split "ส่วนสวน + ↘ คืนหนี้"', 'owner sub line …' · `src/core/finance/closeout.test.ts` 'owner 14,437.00; transfer 22,937.00 of which repay 8,500; tally ok'
- [x] **ST-3** เงินสดที่ต้องจ่ายไม่ติดลบ; หักเกินส่วนแบ่งกดยืนยันไม่ได้ (FERT-6, D-61) — เทสต์: jest `src/__tests__/v2-closeout-rules.test.tsx` 'above the share ตกลง is off and the cap is said; the share exactly leaves 0.00 cash', 'netting raises the cap … never below'
- [x] **ST-4** แถบ "รวมเท่ายอดขาย ตรงถึงสตางค์" + "ดูที่มา" (ตรวจ 3 ข้อ); ไม่ตรง = แถบสีส้มและยืนยันไม่ได้ (D-72 แก้ 2026-10-31) — เทสต์: `closeout.test.ts` ('③ names the farm line …', 'then invalid, then tally') · `closeout.fuzz.test.ts` · jest `v2-closeout-pay.test.tsx` 'ดูที่มา is an underlined link, not a pill'
- [ ] **ST-5** แตะการ์ดคนกรีด → แผ่น "<ชื่อ> ได้เท่านี้มาจาก": บรรทัดละจุด (ชื่อสวน+จุด · N เข่ง · กก.) → × ราคา = ยอด → × ส่วนแบ่ง% = ส่วนแบ่ง → หักหนี้ → ปัดเศษ (ตัวเลือก) → **เงินสดที่ต้องจ่าย**; ตัวเลขเต็มทศนิยม 2 (แผ่นรายละเอียด ไม่ย่อ k/m ตาม summary-lines ข้อ 1); แถว "ดูเข่งของ<ชื่อ> ›" เปิดรายการเข่ง (`/v2/sale/<id>/history`) ที่กรองคนนี้ไว้แล้ว (พารามิเตอร์ใหม่ `?tapper=`); ทุกบรรทัดมาจาก `tapperDerivation` (E05-S01 SC-7) ไม่คิดใหม่ในหน้าจอ; การ์ดยังแตะเพื่อหักหนี้ได้เหมือนเดิม — ทีมเลือก: แตะพื้นที่ชื่อ/ตัวเลขเงินสดเปิดแผ่นนี้ ส่วนแถวหักหนี้เปิดแผ่นหักหนี้เดิม (mockup หน้า 5) (ทีมเลือก: SET-1 + AC เดิม "แตะตัวเลขแล้วเห็นขั้นตอนถึงจุด/เข่ง"; หน้าเดียวต่อคน ตาม phone-form-ux ข้อ 8 "รายละเอียดอยู่ห่างหนึ่งแตะ") — เทสต์: jest ใหม่ใน `src/__tests__/v2-closeout-summary.test.tsx` 'ST-5 tapping แดง opens where 9,188.00 comes from: จุด 1 350 kg → 18,375.00 → 9,187.50 → +0.50 → 9,188.00' + 'ST-5 ดูเข่งของแดง opens history?tapper=red' + Playwright ใหม่ `e2e/v2-sale.spec.ts` ภาพแผ่นที่ 390×844 และ `textFit` ที่ 320 × L ไม่มี FAIL
- [x] **ST-6** ข้อความไทยทั้งหมด ใช้ token จาก design system; ไม่มีอะไรถูกตัดหรือ "…" — เทสต์: Playwright `e2e/v2-money.spec.ts` 'summary cards: short money, exact one tap away, nothing clipped, at <width> px text <size>'
- หมายเหตุ M: AC เดิม "ก่อน E06-S04 พร้อม บรรทัดหักหนี้แสดง 0" ไม่ใช้แล้ว (E06-S04 มีแล้ว) — ตัดออก

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E05-q-tapper-money-source` 2026-12-01T05:01:28.876Z: "ก · (แนะนำ) มี แตะชื่อหรือเงินสดเปิดแผ่นนี้ แถวหักหนี้ยังเปิดหักหนี้เหมือนเดิม"
  → มี: แตะชื่อหรือเงินสดในการ์ดคนกรีดเปิดแผ่น "ได้เท่านี้มาจาก" (ST-5) · แถวหักหนี้ยังเปิดหักหนี้เหมือนเดิม
- `E05-q-diff-who-absorbs` 2026-12-01T04:22:31.581Z: "ทำให้เป็น option ต่อการขายที่เกินขึ้นละกัน นี่เป็น very rare case เพราะเรามีตรวจให้ตรงกันอยู่แล้ว มันไม่ควรจะเกิดด้วยซ้ำ ถ้าคุณจะทำจริงๆ เอาไปหลัง v1"
  → หลัง V1 (ดู E05-S03)

## Offline / sync

- อ่านอย่างเดียวจาก log ใช้ได้ออฟไลน์; ข้อมูลที่ sync เข้ามาอัปเดตหน้าจอทันที

## Test plan

- [x] Component: ค่าทุกช่องตรงกับ fixture (`v2-closeout-summary.test.tsx`, `v2-closeout-pay.test.tsx`)
- [x] e2e: แดง/นัด แยกการ์ด, สวนรวมถูก (`e2e/v2-sale.spec.ts` E05-S11 story example)
- [ ] jest + Playwright ใหม่ของ ST-5 (ชื่อเทสต์ตาม AC) + ภาพจาก script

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
- ?14 ระบุบัญชีปลายทางไหม → **ไม่บังคับ; มีการตั้งค่ารายการบัญชีรับเงิน + บัญชีค่าเริ่มต้น เลือกได้ตอนสรุปเงิน** (D-38) — ความต้องการใหม่ บันทึกเป็น story candidate ใน `docs/epics/e05-reconciliation-settlement.md`; story นี้แสดงยอดโอนโดยไม่บังคับบัญชี
- ?12 ปัดให้คนกรีด ฝั่งเจ้าของเก็บสตางค์ → **ใช่** (E05-S02)

## AC เดิม → อยู่ที่ไหน (คัดแยก 2026-11-30)

| AC เดิม | อยู่ที่ไหน |
|---|---|
| การ์ดคนกรีด กก. ยอด ส่วนแบ่ง หักหนี้ ปัดเศษ เงินสด | E04-V2 ส่วน 4 'สรุปยอดส่วนแบ่ง' · E05-S11 (Done #130) |
| การ์ดเจ้าของ โอนเข้าบัญชี | E04-V2 ส่วน 4 'การ์ดเจ้าของสวน' |
| เงินสดเด่นสุด ไม่ติดลบ | E05-S11 · E06-S04 'ไม่เกินส่วนแบ่ง' |
| เทียบยอด ตรงถึงสตางค์ | E04-V2 ส่วน 4 'เทียบยอด' |
| แตะตัวเลข → เห็นขั้นตอนคำนวณ | **ยังเหลือ** — ไม่พบใน `src/v2/sale/closeout` |
| ก่อน E06-S04 หักหนี้ = 0 | ไม่ใช้แล้ว — E06-S04 มีแล้ว |
| ข้อความไทย แนวตั้ง token | `src/ui` + `design/tokens.ts` (แนวตั้งไม่ล็อก ดู E04-S05) |
