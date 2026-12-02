# Story E03-S07: ค่าตั้งต้นเข่ง และตั้งค่าวันขาย

Status: Done (ผ่านรีวิวอิสระ ผู้รีวิว 2 session_01LA7pk6wz3D6FDc6svEdFFN บน dev a113a21 2026-12-02: AC ครบ ไม่มีข้อผิด · เทสต์ที่ขาด 2 ข้อเติมใน `chore/e11-s02-e03-s07-tests` · ลีด 10 สั่งตั้ง Done) · เดิม: Review (ทีม dev 8 ปิดสตอรี่ 2026-12-01 · รอรีวิวอิสระ + CI) · เดิม: Ready (owner agreed AC 2026-12-01 "ก · (แนะนำ) ตกลงทุกอีพิก เริ่มโค้ดตามลำดับ M3→M7" (ตัดตอน)) · เดิม: Draft (AC ทีมเลือก: ตามหน้าที่ทำแล้วบน dev + คำตอบเจ้าของ 2026-10-03 ในไฟล์นี้ · ไม่ถามเจ้าของ ตามกฎเจ้าของ 2026-11-30 ผ่านลีด "ถามเจ้าของให้น้อยที่สุด" · รอลีดตั้ง Ready — M3 2026-11-30)
Weight: 1.34 (0.67 เดิม + 0.67 จาก E03-S04 ที่ย้ายไปหลัง 1.0 ตาม `answers/m3-scope` 2026-12-01 · กฎ Weight ข้อ 4 · ผู้รับ Weight: ลีดเลือก 2026-12-01 ไม่ใช่เจ้าของเลือก)

## Context

- Epic: `docs/epics/e03-master-data.md`
- PRD: MD-7, MD-9, D-6, D-7, D-8, SYNC-6
- แทนที่: tare/น้ำหนักสุทธิต่อกองใน `pile_added` + S27; ค่ากดค้าง 1500 ms ใน `design/tokens.ts` (`duration.hold`); เสียงเปิด/ปิดใน `src/speech/preference.ts` (S10)
- ขึ้นกับ: E03-S01

## คำอธิบาย

ตั้งค่าที่การชั่งใช้ไว้ที่เดียว: น้ำหนักเข่งสุทธิมาตรฐานและ tare ภาชนะ, โหมดตรวจศูนย์/tare, เวลากดค้าง,
เสียง และช่วงเวลาจับนับซ้ำ

## Acceptance criteria

- [x] ค่าตั้งต้นเข่งสุทธิ: มี 50 และ 60 กก. เพิ่มได้; ค่า tare หลายค่าได้; อย่างละหนึ่งค่าเป็นค่าเริ่มต้นการขายใหม่ (MD-7) — vitest `master.test.ts` "defaults…50 and 60 kg built in", "adds a pair, makes it the default…" · jest "adds a net + basket pair…", "every group setting saves…" (`make-default-builtin-60`)
- [x] โหมดตรวจศูนย์/tare: ทุกจุด (ค่าเริ่มต้น) · เฉพาะจุดแรกของแต่ละสวน · ข้ามทั้งหมด (MD-9, SALE-6) — vitest "defaults…zero check every point", "a settings change patches only…" (`first-per-farm`) · jest "every group setting saves…" (`zero-skip`) · e2e ข้าม → reload ยังข้าม
- [x] เวลากดค้าง ตั้งได้ในช่วง ~0.5–1 วินาที (D-7); เป็นค่าของเครื่อง แสดง/แก้ได้จากหน้าตั้งค่าวันขาย พร้อมป้าย "เฉพาะเครื่องนี้" (D-79) — vitest "validates ranges…" (`validHoldMs` 400/500/1000/1100) · jest "hold time is this device's only, labelled so, and stays within 0.5–1 s" (ป้าย `hold-device-only`, 0.7 → 0.8 → หยุดที่ 1.0)
- [x] เสียงภาษาไทย เปิด/ปิด (D-8) — jest "เครื่องนี้…nothing here syncs" (`device-speech-off` เลือกได้, master ไม่เปลี่ยน) · อยู่หน้าเครื่องนี้ตามคำตอบเจ้าของ 2026-10-03
- [x] ช่วงเวลาจับนับซ้ำ ตั้งได้ 7–10 วินาที (SYNC-6) — vitest "validates ranges…" (`validDupWindow` 6/7/10/11) · jest "every group setting saves…" (8 → 10, หยุดที่ 10)
- [x] น้ำหนักเก็บเป็นกรัมจำนวนเต็ม (NFR-3) — vitest "defaults…" (`netG` 50_000/`basketG` 2_000), "validates ranges…" (`validPairKg(55.5,3)` = false) · jest "adds a net + basket pair…" เก็บ [55000, 3000]
- [x] น้ำหนักเข่ง/ตะกร้าในตั้งค่า ใช้ความละเอียดตามประเภทตาชั่ง: ไม่มีทศนิยม (ค่าเริ่มต้น) = ใส่ทีละ 1 กก. (?19, D-66) (D-74) — jest "scale type: whole kg on, one decimal shown but not selectable yet" · "adds a net + basket pair in whole kg…" (ทีละ 1 กก.) · Q19 เจ้าของยังไม่ตอบ: ใช้ทีละ 1 กก. ตาม D-74
- [x] ช่องโหมดเลขเข่งอยู่หน้าตั้งค่าวันขายแบบกระชับ ไม่มีประโยคบอกว่าเป็นค่าตั้งต้น; ใช้คำ "น้ำหนักยางสุทธิ" และวางน้ำหนักตะกร้าคู่กัน (F1, คอมเมนต์หน้า 3) (D-74) — jest ใหม่ "says น้ำหนักยางสุทธิ beside น้ำหนักเข่ง, and no line calls anything ค่าตั้งต้น (D-74 F1)" (เขียนเพิ่มในรอบปิดนี้ เพราะข้อนี้ยังไม่มีเทสต์; ทดลองใส่ "ค่าตั้งต้น" ในคำอธิบายโหมดเลขเข่ง → เทสต์แดง แล้วคืนค่า)

### M3 เทียบแอปจริงบน dev (`f7b42ac`, 2026-11-30, ภาพ `docs/ux/screenshots/v2/m3/before/e03-s07-sale-settings-1..3.png`)

AC ข้างบนไม่ได้แก้ข้อความ แต่ละข้อเทียบกับหน้าจริง `/v2/sale-settings` (`src/v2/farm/sale-settings-screen.tsx`):

| AC | บนแอปจริง |
|---|---|
| ค่าตั้งต้นเข่ง 50/60 + tare + ค่าเริ่มต้น | การ์ด "น้ำหนักยางสุทธิ + น้ำหนักเข่ง" เป็นคู่ (สุทธิ, เข่งเปล่า) เพิ่มคู่ได้ ป้าย "ค่าเริ่มต้น" + ลิงก์ "ใช้เป็นค่าเริ่มต้น" (tare เก็บเป็นคู่กับน้ำหนักสุทธิ ไม่ใช่รายการแยก) |
| โหมดตรวจศูนย์ 3 แบบ | กระเบื้อง ทุกจุด / จุดแรกของสวน / ข้าม · ค่าเริ่มต้น ทุกจุด (`master.ts` `zeroCheck: 'every'`) |
| เวลากดค้าง 0.5–1 วินาที ของเครื่อง | การ์ด "วิธีนับเข่ง" ป้าย "เฉพาะเครื่องนี้ · ไม่ส่งไปเครื่องอื่น" · − 0.7 วินาที + · `validHoldMs` 500–1000 · ค่าเริ่มต้น 700 (`hold-preference.ts`) |
| เสียงไทย เปิด/ปิด | อยู่หน้า "ตั้งค่าเครื่องนี้" (`device-screen.tsx`) เพราะเป็นค่าของเครื่อง (คำตอบเจ้าของ 2026-10-03 ด้านล่าง) — ไม่อยู่หน้าตั้งค่าวันขาย |
| ช่วงจับนับซ้ำ 7–10 วินาที | − 8 วินาที + · `validDupWindow` 7–10 · ค่าเริ่มต้น 8 |
| น้ำหนักเป็นกรัมจำนวนเต็ม | คู่น้ำหนักเก็บ `netG` / `basketG` |
| ความละเอียดตามตาชั่ง (ไม่มีทศนิยม) | การ์ด "ประเภทตาชั่ง" ไม่มีทศนิยม (เลือกอยู่) · ทศนิยม 1 ตำแหน่ง "ยังไม่พร้อมใช้งาน" (D-66) · เพิ่มคู่ใช้ − + ทีละ 1 กก. |
| โหมดเลขเข่งแบบกระชับ | การ์ด "โหมดเลขเข่ง" 2 ตัวเลือกพร้อมตัวอย่าง · ไม่มีประโยค "ค่าตั้งต้น" |

ที่มีเพิ่มนอก AC: "ผ่อนหนี้ได้สูงสุด" (E06-S09). หน้านี้ยาว 1.84 จอ เป็นหน้าตั้งค่า (เลื่อนได้ตามกฎ phone-form-ux ข้อ 1).
ยังไม่ได้ตรวจในรอบนี้: เทสต์ jest/vitest/e2e ของหน้านี้ (ตรวจตอนปิดสตอรี่) · ข้อ Q19 ทศนิยมของน้ำหนักเข่ง เจ้าของยังไม่ตอบ (ใช้ทีละ 1 กก. ตาม D-74).
เทสต์ที่ใช้ปิด AC (script ทั้งหมด): `src/core/master.test.ts` (ค่าเริ่มต้น, คู่น้ำหนัก, `validHoldMs` 500–1000, `validDupWindow` 7–10, กรัมจำนวนเต็ม) · `src/__tests__/v2-farm-settings.test.tsx` (แต่ละตัวเลือกบันทึกและแสดงค่า, ป้าย "เฉพาะเครื่องนี้") · `e2e/v2-farm.spec.ts` (`/v2/sale-settings` ออฟไลน์ → reload ค่าคงอยู่ + ภาพจาก script) — ทีม dev ตรวจว่าแต่ละข้อมีเทสต์จริง ข้อไหนขาดให้เขียนเพิ่ม

เงื่อนไขไปขั้นถัดไป: Review แล้ว 2026-12-01 (ทีม dev 8) → รีวิวอิสระผ่าน + CI เขียวบน head เดียวกัน → merge → Done · ใคร: ผู้รีวิว แล้วลีด · รอ: ผู้รีวิว

## Offline / sync

- แก้ตั้งค่าออฟไลน์ได้; ค่าระดับกลุ่มฟาร์ม sync ทุกเครื่อง; ค่าระดับเครื่องไม่ sync (ดูคำถาม)
- การขายที่เริ่มแล้วเก็บ snapshot ค่าที่ใช้ — แก้ตั้งค่าทีหลังไม่เปลี่ยนเข่งที่บันทึกแล้ว

## Test plan

- [x] Vitest: projection ตั้งค่า (ค่าเริ่มต้น, เพิ่มค่าตั้งต้น, เลือกค่าเริ่มต้น); ปฏิเสธเวลากดค้าง/ช่วงจับซ้ำนอกช่วง
- [x] jest-expo: หน้าตั้งค่า แต่ละตัวเลือกบันทึกและแสดงค่าปัจจุบัน
- [x] Playwright: เปลี่ยนตั้งค่าออฟไลน์ → reload → ค่าคงอยู่

## Verification

ปิดสตอรี่ 2026-12-01 (ทีม dev 8) บน dev `35c9f2a` หลัง `npm ci` — โค้ดหน้าจอไม่เปลี่ยน มีแค่เทสต์ jest เพิ่ม 1 ข้อ (AC สุดท้าย)

- [x] vitest `src/core/master.test.ts` — 66/66 ผ่าน (ชุด "sale settings — E03-S07" 4 ข้อ)
- [x] jest `src/__tests__/v2-farm-settings.test.tsx` — 10/10 ผ่าน (รวมข้อใหม่ D-74 F1)
- [x] Sandbox run performed: `npx expo export --platform web --output-dir dist` + Playwright phone-portrait บน Chromium ของเครื่อง
  (`/opt/pw-browsers/chromium`, config ชั่วคราวนอก git) — `e2e/v2-farm.spec.ts` "add and edit everything offline, still there after a reload" ผ่าน (13.4 วินาที):
  `/v2/sale-settings` ออฟไลน์ เลือก "เริ่มนับเข่ง 1 ทุกจุด" + ตรวจตาชั่ง "ข้าม" → กลับออนไลน์ เปิดใหม่ → ทั้งสองค่ายังถูกเลือก
- [x] tsc / eslint สะอาด
- [x] Screenshots — ไม่มีการเปลี่ยน UI ในรอบนี้; ภาพหน้าจริงบน dev: `docs/ux/screenshots/v2/m3/before/e03-s07-sale-settings-1..3.png`
- ไม่ได้ตรวจ: การขายที่เริ่มแล้วใช้ค่าเดิม (snapshot, หัวข้อ Offline / sync) ไม่อยู่ใน AC และไม่ได้ทดสอบในรอบนี้ · e2e ทั้งชุดไม่ได้รัน (รันเฉพาะข้อของสตอรี่นี้ ที่เหลือรอ CI)

## Dev notes

- 2026-12-02, dev team 9 (`chore/e11-s02-e03-s07-tests`), the review gaps: (1) `src/core/sale-move.test.ts`: with nothing picked and no point yet, a new sale takes the group default pair (`builtin-60` set as default), not `pairs[0]`; fails if `pairForNewPoint` drops `isDefault` or `saleSettings` ignores `defaultPairId`. (2) `src/__tests__/v2-hold-device-time.test.tsx`: a hold counts after this device's own time (0.9 s: nothing at 0.7 s; 0.5 s: counts at 0.5 s); fails if `hold.tsx` uses a fixed 700 ms.
- `dupWindowS` (ช่วงจับนับซ้ำ) is stored and editable but has no effect yet: nothing reads it until E04-S14 builds the duplicate-count check (SYNC-6).

## Code review

## QA notes

## คำถามเจ้าของ

- ค่าใดเป็นของกลุ่ม (ทุกเครื่องเหมือนกัน) ค่าใดเป็นของเครื่อง: เวลากดค้าง · เสียงเปิด/ปิด · โหมดตรวจศูนย์ — (a) ทั้งหมดเป็นของกลุ่ม · (b) เวลากดค้างและเสียงเป็นของเครื่อง ที่เหลือเป็นของกลุ่ม
- ค่าเริ่มต้นของเวลากดค้าง และช่วงจับนับซ้ำ (เช่น 0.7 วินาที / 8 วินาที)?

**คำตอบเจ้าของ (2026-10-03):**
- **เวลากดค้าง + เสียงเปิด/ปิด เป็นของแต่ละเครื่อง**; ที่เหลือ (preset เข่ง/ตะกร้า, โหมดตรวจศูนย์, ช่วงจับนับซ้ำ) เป็นของกลุ่ม
- ค่าเริ่มต้น: **กดค้าง 0.7 วินาที, ช่วงจับนับซ้ำ 8 วินาที**

**คำตอบเจ้าของ (2026-10-03) — ประเภทตาชั่ง (D-66):**
- ตั้งค่ากลุ่ม "ประเภทตาชั่ง" + เปลี่ยนได้ตอนเริ่มการขาย: ไม่มีทศนิยม (ค่าเริ่มต้น, priority) · ทศนิยม 1 ตำแหน่ง (แสดงแต่กดไม่ได้ — "ยังไม่พร้อมใช้งาน")
- ❓ Q19 ทศนิยมของน้ำหนักเข่ง/ตะกร้าในตั้งค่า — เจ้าของขอตอบทีหลัง
