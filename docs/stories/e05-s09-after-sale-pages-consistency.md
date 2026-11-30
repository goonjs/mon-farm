# Story E05-S09: หน้าหลังขายให้หน้าตาและเครื่องหมายตรงกัน

Status: Review (code merged #117 `e2e3ef2`; ขาด: รีวิวอิสระไม่ได้บันทึกในสตอรี่ · ภาพ edge case ตัวเลขยาว/สกรอลล์)
Weight: 1

## Context

- Epic: `docs/epics/e05-reconciliation-settlement.md`
- PRD: SET-4, SET-5, NFR-3 · D-72, D-85
- ต่อจาก: PR #108 (D-85), E05-S03 (หน้า 16), E05-S08 (หน้าเทียบยอด)
- Mockup: `docs/ux/mockups/after-sale-consistency.html`
- Scroll cue: แบบ C ที่เจ้าของเลือก (2026-10-17) จากแบบร่าง artifact "Scroll Cue Options"

## คำอธิบาย

เจ้าของขอให้หน้า ตรวจยอดกับคนซื้อ / สรุปยอดส่วนแบ่ง / การจ่ายเงิน ใช้การ์ดและเครื่องหมายแบบเดียวกัน
ไม่เปลี่ยน logic การเงิน ตัวเลขทุกตัวมาจาก `useSaleMoney` / `settlement` เดิม

## Acceptance criteria

- [x] AC1 (ข้อ 6): หน้าสรุปยอดส่วนแบ่งใช้การ์ดบนสุดแบบเดียวกับหน้าตรวจยอด (น้ำหนัก ราคา เข่ง เข่งไม่เต็ม ยอดเงิน) ร่วม component เดียว
- [x] AC2 (ข้อ 7): การ์ดคนกรีดบนหน้าตรวจยอดแสดงน้ำหนักรวม และรายจุด: ชื่อจุด + น้ำหนักจุด, แถวย่อย "เต็ม N เข่ง" และ "ไม่เต็ม N เข่ง" พร้อมน้ำหนักจริง (ไม่ใช้ N × 50 ตามที่เจ้าของเห็นว่าแปลก; Senior UX ตีความ 2026-10-18) (เจ้าของวาดแนว "- N เข่ง + X กก. @ ชื่อจุด" เป็นแนวทาง; Senior UX จัดเป็นแถวตามนี้ 2026-10-17); การ์ดบนสุดบอกว่าเข่งไม่เต็มแต่ละเข่งเป็นของใคร
- [x] AC3 (ข้อ 8): การ์ดเงินรายคน (component เดียว `PersonMoney`) ใส่เครื่องหมายตรงกับหน้าเทียบยอด: เงินที่คนนั้นได้รับจากสวน = `+`, เงินที่จ่ายออก/ถูกหัก = `−`
- [x] AC4 (ข้อ 9): หน้าการจ่ายเงินแสดงรายละเอียดเงินรายคนด้วย `PersonMoney` ตัวเดียวกับหน้าสรุปส่วนแบ่ง
- [x] AC5 (ข้อ 10): สัญลักษณ์เงิน (บาท) อยู่บรรทัดบน (ป้ายกำกับ) ไม่ตกบรรทัดใหม่เมื่อตัวเลขยาว
- [x] AC6 (ข้อ 13): `FarmScreen` ที่มีแถบปุ่มล่างทุกหน้าใช้ `ScrollCue` (เจ้าของสั่ง 2026-10-17: หน้ายาวทุกหน้าใช้แบบ C แบบเดียว): ขณะยังเลื่อนต่อได้ แถบปุ่มล่างมีเงาด้านบนและปุ่มจาง (กดได้ ไม่บังคับ) หายเมื่อเลื่อนถึงท้าย

## Offline / sync

N/A — หน้าอ่านอย่างเดียว ไม่เพิ่ม event ใหม่

## Test plan

- [x] Unit: จุดเข่งและเข่งไม่เต็มรายคนบนหน้าตรวจยอด; การ์ดบนสุดมีชื่อเจ้าของเข่งไม่เต็ม
- [x] Unit: `PersonMoney` เครื่องหมาย + / − ครบทุกบรรทัด (ส่วนแบ่ง, จ่ายหนี้, คืนเงินหักกลบ, ปัดเศษ)
- [x] Unit: หน้าจ่ายเงินแสดงบรรทัดแบบเดียวกัน; หน้าสรุปส่วนแบ่งใช้การ์ดบนสุดเดียวกับหน้าตรวจยอด
- [x] Unit: หน่วย "บาท" อยู่ในป้ายกำกับ ไม่อยู่ในข้อความตัวเลข
- [x] Unit: `ScrollCue` — มี cue เมื่อเนื้อหายาวกว่าจอ และหายเมื่อถึงท้าย
- [x] e2e เดิม (`e2e/v2-sale.spec.ts`) ยังผ่าน

## Verification

- [x] Sandbox run: `npm run build:web` + Playwright `e2e/v2-sale.spec.ts` (phone-portrait) 4/4; jest 426/426; tsc and eslint clean
- [x] Screenshots (UI) — golden path: `docs/ux/screenshots/ui-v2/sale/16-check.png`, `17-settlement.png`, `19-payment.png`; mockup `docs/ux/screenshots/after-sale-consistency-mockup.png`
- [ ] Screenshots (UI) — edge cases: ตัวเลขยาว/สกรอลล์ ครอบด้วย unit test (ยังไม่มีภาพ)

## เทสต์ต่อ AC (E05 spec 2026-11-30 · เพิ่มที่อยู่เทสต์เท่านั้น ไม่เปลี่ยนสถานะ)

หมายเหตุ M: หน้า 17/19 เดิมถูกแทนด้วยสรุปจ่าย/จ่ายเงินของ E05-S11 (#130) แล้ว เทสต์จึงย้ายตาม

- AC1 — เทสต์: jest `src/__tests__/v2-closeout-summary.test.tsx` 'the sale strip opens รายละเอียดการขาย with today's figures' (การ์ดเดียวกับหน้าตรวจยอด คัดมาไว้ใน `summary-sale-sheet.tsx`)
- AC2 — เทสต์: jest `src/__tests__/v2-sale-money.test.tsx` 'check: our figures, one tap "ตรงกันทั้งหมด" records it' (`check-point-*`, `check-short-*`) · Playwright `e2e/v2-sale.spec.ts` 'E04-S25 check page: top card count = tapper cards, short line N = N rows, kg agree (offline)'
- AC3 — เทสต์: jest `v2-sale-money.test.tsx` 'MoneyLines (E05-S09 AC3): + from the farm, − paid out' (3 เคส)
- AC4 — เทสต์: jest `src/__tests__/v2-closeout-pay.test.tsx` 'step bar, tally strip, แดง 5,938.00 with its sub line …'
- AC5 — เทสต์: jest `v2-sale-money.test.tsx` (`check-total` ไม่มีคำว่า "บาท" — หน่วยอยู่ในป้าย) · Playwright `e2e/v2-money.spec.ts` 'summary cards: … nothing clipped' (ตัวเลขยาวไม่ตกบรรทัด)
- AC6 — เทสต์: jest `src/ui/scroll-cue.test.tsx` 'more below: cue on; at the end: cue off', 'short page: no cue, the action stays'
- ที่ขาดสำหรับ Done (เดิม): ภาพ edge case ตัวเลขยาว/สกรอลล์ — ทำได้ด้วย script: Playwright seed การขาย ฿ 9,999,999.99 แล้วถ่ายหน้าตรวจยอดและสรุปจ่ายที่ 320 × L (`textFit` = [])

## Code review

- Reviewer (agent/session แยก):

## Dev notes

- ทดสอบเขียนก่อนโค้ด แต่ไม่ได้รันให้เห็นว่าแดงก่อน (ผ่านตั้งแต่รันแรกหลังเขียนโค้ด)
- ข้อ 6: การ์ดบนหน้า 17 เปลี่ยนจากบรรทัด "กก. × ราคา = ยอด" (D-85) เป็นการ์ดเดียวกับหน้า 16 ตามที่เจ้าของขอ; `SaleToday` ถูกแทนด้วย `SaleCard`; testID `sale-today` → `settle-card`
- ข้อ 10: หน่วย "บาท" ย้ายไปอยู่ในป้ายกำกับของ `TotalRow` ("ยอดเงิน (บาท)") ตัวเลขอยู่เดี่ยวๆ
- ข้อ 13: แบบ C (เงาแถบล่าง + ปุ่มจาง) ใช้กับ `FarmScreen` ทุกหน้าที่มี footer (ตามเจ้าของ); cue ขึ้นเฉพาะเมื่อเนื้อหายาวกว่าจอ
- หน้าจ่ายเงิน: เอาบรรทัด "หัก…" เดิมออก ใช้ `MoneyLines` แทน (ข้อความ `v2s.ded*` ลบแล้ว)
- ข้อ 7: เจ้าของแก้แบบหลังเห็นภาพ: เลิกจุดเข่ง ใช้รายจุดแทน

## Code review

- Reviewer (agent แยก, read-only): ไม่มี blocking; medium 1 (จุดเข่งไม่เต็มถูกตัดเมื่อเกิน 24) แก้แล้ว; low: ใช้ WayLabel ร่วมกับ DirLabel, signed(0) ไม่ใส่เครื่องหมาย, guard testID ของ ScrollCue, เพิ่ม unit test ของ MoneyLines ครบทุกบรรทัด — แก้แล้ว
