# Story E04-S04: กดค้างสั้นบันทึกเข่ง + แก้บั๊กสองนิ้วแตะแล้วนับ (S32)

Status: Draft (AC ทีมเลือก: คำตอบเจ้าของ 2026-10-03 (นิ้วที่สองยกเลิกทันที), SALE-8, `src/v2/sale/hold.tsx` · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด · รอลีดตั้ง Ready — E04 spec 2026-11-30) · เดิม: Draft
Weight: 0.8
เงื่อนไขไปขั้นถัดไป: ลีดอ่าน AC สเปก E04 แล้วตั้ง Ready · ลีด · รอลีด

## Context

- Epic: `docs/epics/e04-sale-weighing.md`
- PRD: SALE-8, D-7
- ต่อจาก: S8 (`src/components/HoldStage.tsx`), S32 (ยังเปิด — เจ้าของทดสอบซ้ำแล้วยังเกิด) — เวลากดค้าง 1500 ms (`duration.hold`) → ค่าจาก E03-S07
- ขึ้นกับ: E03-S07, E04-S01

## คำอธิบาย

กดค้างสั้น ~0.5–1 วินาที บันทึกเข่งเต็มหนึ่งเข่ง แตะครั้งเดียว ปัด หรือแตะหลายนิ้ว ไม่นับเด็ดขาด
และปิด S32 ด้วยการทดสอบบนเครื่องจริง

## Acceptance criteria

- [ ] กดค้างครบเวลาที่ตั้ง = บันทึกเข่งเต็ม 1 เข่ง ตามน้ำหนักสุทธิที่เลือก (SALE-8)
- [ ] แตะครั้งเดียว / ปัด / ปล่อยก่อนเวลา → ไม่นับ (บันทึก `reject` เป็นหลักฐาน คงจาก S8)
- [ ] pinch / แตะสองนิ้ว ไม่นับ — รวมกรณี `pointercancel` / `touchcancel` (SALE-8, S32)
- [ ] ทดสอบบน Android จริง (dev client ไม่ใช่ Artifact preview) — pinch 20 ครั้ง นับ 0 เข่ง
- [ ] ระยะเวลาขอบ: เวลาที่ตั้ง − 1 ms ไม่นับ, + 1 ms นับครั้งเดียว (fake timers)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E04-q-two-finger-tap-mode` 2026-12-01T05:00:13.343Z: "ก · (แนะนำ) ทั้งสองแบบ: สองนิ้ว = ไม่นับ (กันมือ/ฝ่ามือโดนจอ)"
  → นิ้วที่สองแตะจอ = ไม่นับ ทั้งโหมดกดค้างและโหมด "แตะครั้งเดียว" (กันมือ/ฝ่ามือโดนจอ)

## AC สเปก E04 (2026-11-30) — เทียบกับแอปจริงบน dev

ของที่มีแล้ว: `src/v2/sale/hold.tsx` (`useHold`, `HoldStage`) ใช้ทั้งหน้านับเข่งและโหมดสาธารณะ เวลากดค้างเป็นค่าของเครื่อง ค่าเริ่มต้น 0.7 วิ รับ 0.5–1 วิ (`src/store/hold-preference.ts`) ปล่อยก่อนเวลาบันทึก `reject` · ยังไม่มี: การยกเลิกเมื่อมีนิ้วที่สอง (คำตอบเจ้าของ 2026-10-03 ด้านล่าง: "ยกเลิกทันที")

**ทำแล้ว (มีเทสต์อยู่แล้ว)**

- [x] **HD-1** กดค้างครบเวลาที่ตั้ง = เข่งเต็ม 1 เข่ง ตามน้ำหนักสุทธิของจุด — เทสต์: `src/__tests__/v2-sale-review.test.tsx` "#8 … held for the hold time counts once", `v2-sale-weigh.test.tsx` "hold counts a full basket…"
- [x] **HD-2** แตะครั้งเดียว / ปล่อยก่อนเวลา → ไม่นับ และบันทึก `reject` (`released-early`) — เทสต์: `v2-sale-review.test.tsx` "let go early counts nothing and reports the attempt", "a mouse click after a full hold does not count twice"
- [x] **HD-3** โปรแกรมอ่านจอ / Enter / Space นับครั้งเดียว ไม่บันทึก reject — เทสต์: `v2-sale-review.test.tsx` "a screen-reader click…", "Enter or Space counts once…"

**ยังเหลือ**

- [ ] **HD-4** นิ้วที่สอง (หรือฝ่ามือ) แตะลงระหว่างกดค้าง → ยกเลิกทันที ไม่นับ เส้นความคืบหน้ากลับเป็น 0 และบันทึก `reject` 1 ครั้ง; กดค้างที่เริ่มด้วยสองนิ้วก็ไม่นับ — ตามคำตอบเจ้าของ 2026-10-03 (SALE-8) — เทสต์: jest `src/__tests__/v2-hold-multitouch.test.tsx` (ใหม่) ยิง `onTouchStart` ที่ `nativeEvent.touches.length = 2` ระหว่าง fake timer แล้วเดินเวลาเกิน hold → ไม่มี `accept`; Playwright `e2e/v2-sale.spec.ts` เทสต์ใหม่ใช้ CDP `Input.dispatchTouchEvent` สองจุด (pinch) 20 ครั้ง → `fig-done` ไม่เปลี่ยน + ภาพจาก script
- [ ] **HD-5** การกดถูกยกเลิกโดยระบบ (`pointercancel` / `touchcancel` / responder terminate เช่น ปัดจอ) → ไม่นับ — เทสต์: jest เดียวกัน ยิง `onResponderTerminate` / `pointercancel`; Playwright CDP `touchCancel` → ไม่นับ
- [ ] **HD-6** ขอบเวลา: ค้างนาน (เวลาที่ตั้ง − 1 ms) ไม่นับ, ครบเวลาที่ตั้งนับครั้งเดียว และไม่นับซ้ำแม้ค้างต่ออีก 2 วิ — เทสต์: jest `v2-hold-multitouch.test.tsx` fake timers ที่ 500 / 700 / 1000 ms
- [ ] **HD-7** ปุ่มย้อนกลับ (`HoldButton`) ใช้กติกา HD-4…HD-6 เดียวกัน — เทสต์: jest เดียวกัน กับ testID `tool-undo`
- [ ] **HD-8** บนเครื่อง Android จริง (dev client): pinch / ปัด / แตะสองนิ้ว 20 ครั้ง นับ 0 เข่ง — เจ้าของตรวจบนเครื่อง (เหตุผล: ทีมไม่มีเครื่อง Android จริง; การสัมผัสหลายนิ้วของ RN บนเครื่องจริงต่างจากเบราว์เซอร์) · ทีมเลือก: ถ้าลีดมีเครื่อง ให้ลีดหรือ QA ทำแทน แล้วจดผลใน QA notes

หมายเหตุ M: โหมด "แตะเดียว" (E04-S17, ค่าของเครื่อง) ไม่อยู่ใต้ HD-6; HD-4 ใช้กับโหมดแตะด้วย (สองนิ้ว = ไม่นับ)

## Offline / sync

- ไม่เกี่ยวกับเครือข่าย; เข่งที่บันทึกรอดการปิดแอป/ล็อกจอ (NFR-2)

## Test plan

- [ ] jest-expo: `HoldStage` ขอบเวลาตามค่าตั้ง, ปล่อยก่อน, นิ้วที่สอง, `pointercancel`
- [ ] Playwright (CDP touch): pinch + touchCancel ไม่นับ (คง test S32 ใน `e2e/counter.spec.ts`)
- [ ] เครื่องจริง: pinch/ปัด/แตะ บน Android ผ่าน dev client

## Verification

## Dev notes

## Code review

## QA notes

## คำถามเจ้าของ

- นิ้วที่สองแตะลง "ระหว่าง" การกดค้างที่ตั้งใจ (เช่น ฝ่ามือ/ถุงมือโดน): S8 ตัดสินให้กดค้างนับต่อ — PRD ว่า "แตะหลายนิ้วไม่นับ" ใช้แบบไหน (a) ยกเลิกทันทีเมื่อมีนิ้วที่สอง · (b) คงแบบ S8 ยกเลิกเฉพาะเมื่อเริ่มด้วยสองนิ้ว/ถูก cancel

**คำตอบเจ้าของ (2026-10-03):**
- นิ้วที่สอง/ฝ่ามือแตะระหว่างกดค้าง → **ยกเลิกทันที** (ไม่นับ) ตาม PRD SALE-8
