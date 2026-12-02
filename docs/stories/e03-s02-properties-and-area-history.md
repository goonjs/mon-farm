# Story E03-S02: สวน (ที่ดิน) พร้อมประวัติพื้นที่

Status: Done (ปิดสตอรี่ 2026-12-02 dev team 11: รีวิวอิสระระดับสตอรี่ผ่าน ดู Code review · AC ส่วน V1 ติ๊กครบ · ส่วนที่ไปหลัง V1 ตามคำเจ้าของที่ยกไว้ในแต่ละข้อ: การ์ดอากาศ `answers/E03-q-weather-card-v1` "ก · (แนะนำ) ไปหลัง V1 พร้อมอีพิกอากาศ · V1 เก็บพิกัดสวนได้อยู่แล้ว" และไฟล์สัญญา 2 ข้อ `answers/E11-q-receipt-photo-v1` "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)") · เดิม: Review (ก) ต้องรีวิวอิสระ: AC ส่วน V1 ติ๊กครบพร้อมหลักฐาน · ส่วนที่ไปหลัง V1: การ์ดอากาศใช้ GPS สวน (เจ้าของตอบ `answers/E03-q-weather-card-v1` saved_at 2026-12-02T10:37:47.609Z คำต่อคำ: "ก · (แนะนำ) ไปหลัง V1 พร้อมอีพิกอากาศ · V1 เก็บพิกัดสวนได้อยู่แล้ว") และแนบไฟล์สัญญา 2 ข้อ · ส่วน Code review ยังไม่มีรีวิวอิสระที่ระบุ session + commit (process.md ข้อ 9) · เดิม: Review (ค) ต้องเขียนโค้ด/เทสต์เพิ่ม: AC GPS → การ์ดอากาศใช้พิกัดสวน (ยังไม่พบว่าการ์ดใช้พิกัดสวน) · แนบไฟล์สัญญา 2 ข้อย้ายไปหลัง V1 (เจ้าของตอบ `answers/E11-q-receipt-photo-v1` saved_at 2026-12-02T02:24:13.372Z คำต่อคำ: "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)") · เดิม: Review (ค) ต้องเขียนโค้ดเพิ่ม: แนบไฟล์/รูปสัญญาเช่าสวนทุเรียน (AC แนบสัญญา + AC เครื่องอื่นไม่เห็นไฟล์) ยังไม่มีใน `farms-screens.tsx`/`master.ts` บน dev f7b42ac; AC GPS→การ์ดอากาศ ยังไม่พบว่าการ์ดใช้พิกัดสวน · เดิม: Review (เจ้าของตกลง AC 2026-10-03 · คัดแยก 2026-11-30: สร้างแล้วใน #79 (`PropertyRecord`/`AreaEntry`, `src/v2/farm/farms-screens.tsx`) · ขาด: ตรวจ AC ทีละข้อ, ภาพหน้าจอ, รีวิวอิสระระดับสตอรี่)
Weight: 0.67

## Context

- Epic: `docs/epics/e03-master-data.md`
- PRD: MD-1, SYNC-10, SYNC-12 · D-27, D-48, D-51, D-58 (แทน D-44 ใน story นี้), D-65
- โค้ดเดิม: ไม่มี (ของใหม่) — ชื่อสวนเดิมเป็นข้อความอิสระใน `sale_started.farmName` (S6)
- ขึ้นกับ: E03-S01 (รูปแบบข้อมูลหลักเป็น event, คำบนจอ "ลบ"/"กู้คืนได้", วันที่ พ.ศ.)
- ใช้ป้ายจาก E01-S15 (สถานะข้อมูลรายฟิลด์ SYNC-12)
- ใช้ต่อโดย: E03-S03 (จุดชั่งใต้สวน), E13-S01/WX (การ์ดพยากรณ์อากาศใช้ GPS ของสวน — D-51)

## คำอธิบาย

เพิ่มสวนเป็นข้อมูลหลัก (ยาง/ทุเรียน) เก็บพื้นที่เป็นไร่แบบมีวันที่ เพื่อให้การวิเคราะห์ใช้พื้นที่ ณ เวลานั้น

## Acceptance criteria

- [x] สร้าง / แก้ / ลบ (กู้คืนได้) สวนได้: ชื่อ*, ประเภท* (ยาง / ทุเรียน) (MD-1, D-65) — ✓ `src/core/master.ts` + `master.test.ts` "properties — E03-S02"; v2-farm-places.test "สวน — form"; master.test "a deleted property is listed as deleted and comes back on restore" (`src/core/master.test.ts:257`) on dev f7b42ac; #79
- [x] พื้นที่ (ไร่) **ไม่บังคับ** — ไม่ใส่ แสดง "ไม่ทราบ"; ใส่แล้วต้องเป็นตัวเลข > 0 (D-65) — ✓ `validateProperty`/`parseRai` + master.test "area may be blank but if given must be a number > 0"; v2-farm-places.test "blank area…stay unknown", "bad values are refused" on dev f7b42ac
- [x] พื้นที่บันทึกพร้อมวันที่มีผล; เปลี่ยนพื้นที่ = เพิ่มรายการใหม่ ไม่ทับของเดิม (MD-1) — ✓ v2-farm-places.test "a new area is a new dated line; the old one stays in the history" on dev f7b42ac
- [x] พื้นที่สองรายการ **วันที่มีผลเดียวกัน → ใช้รายการที่บันทึกล่าสุด** (ทั้งจากเครื่องเดียวและสองเครื่อง) รายการเดิมยังอยู่ในประวัติ (D-65) — ✓ master.test "two entries on the same effective date: the one recorded last wins" + "area, assignment and share events from two devices fold the same" on dev f7b42ac
- [x] ฟังก์ชัน "พื้นที่ ณ วันที่ X" คืนค่าที่มีผลในวันนั้น (หรือ "ไม่ทราบ" ถ้ายังไม่มีรายการ) — ✓ `areaOn` + master.test "area on a date: before / on / after a change; none yet = unknown" on dev f7b42ac
- [x] ปีที่ปลูก **ไม่บังคับ** (พิมพ์เป็น พ.ศ. ตามการแสดงวันที่ D-65) แอปคำนวณอายุ; ไม่ใส่ = ไม่ทราบ — ✓ `ageInYears`/`parsePlantedYear` + master.test "age from the planted year (พ.ศ.)", "planted year: พ.ศ. as typed…" on dev f7b42ac
- [x] GPS ไม่บังคับ; ถ้าไม่ใส่ แสดงเป็น Unknown (MD-1, SYNC-12); GPS นี้คือพิกัดที่การ์ดพยากรณ์อากาศใช้เปิดเว็บภายนอก (D-51) — ✓ ส่วน V1 (ไม่บังคับ + "ไม่ทราบ"): `src/core/master.test.ts` "creates a property; area, planted year and GPS are optional and read as unknown" + `src/__tests__/v2-farm-places.test.tsx` "a new area is a new dated line; the old one stays in the history" (แถว `property-gps` แสดง "ไม่ทราบ") on dev f2b25ce (แทนการอ้างเทสต์ "needs only a name and a crop…" :138 เดิม ซึ่งไม่ได้ตรวจคำบนจอ — รีวิวเวอร์ N1)
  **ส่วน "การ์ดพยากรณ์อากาศใช้พิกัดนี้" ย้ายไปหลัง V1** — เจ้าของตอบ `answers/E03-q-weather-card-v1` saved_at 2026-12-02T10:37:47.609Z คำต่อคำ: "ก · (แนะนำ) ไปหลัง V1 พร้อมอีพิกอากาศ · V1 เก็บพิกัดสวนได้อยู่แล้ว" (ข้อ AC นี้ไม่ลบ)
- [ ] สวนทุเรียน: แนบไฟล์/รูปสัญญาเช่าได้ — **เก็บในเครื่องได้ทันที ส่วนอัปโหลดรออัปเกรด Blaze** (D-48; เงื่อนไขสัญญาอยู่ E11)
  **ย้ายไปหลัง V1** — เจ้าของตอบ `answers/E11-q-receipt-photo-v1` saved_at 2026-12-02T02:24:13.372Z คำต่อคำ: "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)" · V1: จดเรื่องสัญญาในหมายเหตุแทน (ข้อ AC นี้ไม่ลบ)
- [x] **ลบสวนได้เสมอ (กู้คืนได้)** — ไม่มีการขวางเพราะรายการหักเงินคนกรีด; การขายเก่ายังนับเข่งเดิม ส่วนแบ่งไม่หาย (D-58 แทน D-44) — ✓ ไม่มี `src/core/delete-guard.ts` บน dev f7b42ac; v2-farm-places.test "delete warns its points go too"; vitest `src/store/master-store.test.ts` "a farm whose tapper has deductions can still be deleted" (เพิ่มตอนปิดสตอรี่ 2026-12-02)
- [x] ลบสวนแล้ว **จุดชั่งในสวนนั้นหายตาม** (ไม่ขึ้นตอนเริ่มการขาย ไม่ต้องลบทีละจุด); กู้คืนสวน → จุดชั่งกลับมาด้วย; การขายเก่ายังอ้างถึงได้ (D-65) — ✓ master.test "deleting a farm hides its points; restoring the farm brings them back (D-65 Q9)" on dev f7b42ac
- [ ] ไฟล์สัญญาที่ยังไม่อัปโหลด **เครื่องอื่นในกลุ่มไม่เห็นอะไรเลย** จนอัปโหลดเสร็จ (F16) (D-74)
  **ย้ายไปหลัง V1** พร้อมข้อแนบไฟล์สัญญา — เจ้าของตอบ `answers/E11-q-receipt-photo-v1` saved_at 2026-12-02T02:24:13.372Z คำต่อคำ: "ก · (แนะนำ) หลัง V1 · รุ่นแรกจดในหมายเหตุแทน · ทั้งรูปใบเสร็จ (E11-S01) และไฟล์สัญญา (E03-S02)" (ข้อ AC นี้ไม่ลบ)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E03-q-gps-entry` 2026-12-01T05:03:15.556Z: "ก · (แนะนำ) มีปุ่ม "ใช้ตำแหน่งตอนนี้" กดตอนยืนในสวน (ยังพิมพ์/วางเองได้)"
  → GPS: มีปุ่ม "ใช้ตำแหน่งตอนนี้" (กดตอนยืนในสวน) และยังพิมพ์/วางพิกัดเองได้
- `E03-q-lease-file-v1` 2026-12-01T04:49:36.369Z: "ก · (แนะนำ) เลื่อนไปทำพร้อมเรื่องสัญญาเช่าหลัง 1.0 — ตอนนี้เก็บรูปสัญญาในโทรศัพท์ไปก่อน"
  → AC แนบไฟล์/รูปสัญญาเช่าสวนทุเรียน ย้ายไปหลัง 1.0 (ทำพร้อม E11-S07 สัญญาเช่า) · V1 เก็บรูปสัญญาในโทรศัพท์เอง — ไม่นับใน V1

## Offline / sync

- สร้าง/แก้/ลบออฟไลน์ได้ Pending Sync; sync ตาม E01
- ประวัติพื้นที่เป็น event แบบเพิ่มต่อท้าย สองเครื่องเพิ่มคนละรายการรวมกันได้; วันที่มีผลชนกัน → รายการบันทึกล่าสุดชนะ (ไม่ใช่ Conflict — D-65)
- ไฟล์สัญญาเก็บในเครื่อง ใช้ได้ออฟไลน์; อัปโหลดไป Cloud Storage ไม่อยู่ใน story นี้จนกว่าจะอัปเกรด (D-48, E01-S12)

## Test plan

- [x] Vitest: พื้นที่ ณ วันที่ — ก่อน / ตรงวัน / หลังการเปลี่ยน; ไม่มีรายการ = ไม่ทราบ; สองรายการวันเดียวกัน → รายการบันทึกล่าสุด; GPS ว่าง = Unknown — `src/core/master.test.ts` "area on a date: before / on / after a change; none yet = unknown", "two entries on the same effective date…" (:245), "creates a property; area, planted year and GPS are optional and read as unknown"
- [x] Vitest: ลบสวน → จุดชั่งของสวนไม่อยู่ในรายการให้เลือก; กู้คืน → กลับมา; การขายเก่ายังแสดงจุด/ยอดเดิม — `src/core/master.test.ts` "deleting a farm hides its points; restoring the farm brings them back (D-65 Q9)" (:311) · jest `src/__tests__/v2-sale-money.test.tsx` "a closed sale after its farm is deleted … still shows the point name and the same totals" (เพิ่ม 2026-12-02 ตามรีวิว PR 318 B1: ลบสวนแล้ว การขายที่ปิดแล้วยังแสดงชื่อจุด "จุด 1" น้ำหนัก 50 กก. และยอด 2,425.00 · กรองจุดที่ซ่อนออกจากการหาชื่อจุดใน `money-screens.tsx` แล้วแดง จากนั้นเอาออก)
- [x] Vitest: ลบสวนที่คนกรีดของสวนมีรายการหัก → ลบได้ (D-58; แทนเทสต์ D-44) — `src/store/master-store.test.ts` "a farm whose tapper has deductions can still be deleted" (เพิ่ม 2026-12-02: ผ่านบน dev · ใส่ guard แบบ D-44 ใน `MasterStore.remove` ชั่วคราวแล้วแดง จากนั้นเอาออก) · หนี้และรายการหักของคนกรีดยังอยู่ครบหลังลบ
- [x] jest-expo: ฟอร์มสวน (ประเภท, พื้นที่ + วันที่ ว่างได้, ปีที่ปลูก ว่างได้, GPS ว่างได้, ~~แนบสัญญาสำหรับทุเรียน~~) — ส่วน V1 เท่านั้น: `src/__tests__/v2-farm-places.test.tsx` "needs only a name and a crop; blank area, year and GPS stay unknown", "a typed area takes effect today…", "edits name and crop in place" · แนบสัญญาไปหลัง V1 (คำเจ้าของใน AC)
- [x] Playwright: สร้างสวนออฟไลน์ → reload → ยังอยู่ — `e2e/v2-farm.spec.ts:56` "/ → splash → home → farm settings: add and edit everything offline, still there after a reload"

## Verification

## Dev notes

- D-58: `src/core/delete-guard.ts` (E01-S16) ใช้กติกา D-44 ซึ่งใช้ไม่ได้กับโมเดล MVP — story นี้ **ไม่** ต่อสวนเข้า guard นั้น; guard ถูกเอาออกแล้วใน E06-S07

## Code review

- ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`), #82 (`c48871d`), #90 (`0b2d482`) และ #54/#55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)
- **รีวิวอิสระระดับสตอรี่ 2026-12-02:** ผู้รีวิว `session_01LA7pk6wz3D6FDc6svEdFFN` (ผู้รีวิว 2) บน dev ที่ commit `3779aab` · ผลตามที่ลีด 11 ส่งต่อ: AC ส่วน V1 ผ่านครบ 9 ข้อ (11 ข้อ ลบ 2 ข้อไฟล์สัญญาที่ย้ายไปหลัง V1; ผู้รีวิวยืนยันบน PR 318) · ไม่มีอะไรขวาง Done
- PR ปิดสตอรี่ (เทสต์ D-58 และเอกสารนี้): รอรีวิวอิสระ
- `src/core/master.test.ts` มี describe "review fixes (independent review 2026-10-09)" แต่ไม่มีลิงก์ ไม่มี session ผู้รีวิว และไม่มี commit ที่รีวิว → ไม่นับเป็นรีวิวของสตอรี่นี้

## QA notes

## คำถามเจ้าของ

- อายุสวน: (a) เก็บปีที่ปลูก แอปคำนวณอายุ · (b) พิมพ์อายุเอง
- ลิงก์สัญญาเช่า (ทุเรียน): (a) ทำใน story นี้แค่แนบไฟล์/รูป · (b) รอ entity สัญญาเช่าใน E11 (เงื่อนไขสัญญายังเปิดอยู่)

**คำตอบเจ้าของ (2026-10-03):**
- อายุสวน → **เก็บปีที่ปลูก แอปคำนวณอายุ** (ไม่รู้ปี = ไม่ทราบ/ประมาณ)
- สัญญาเช่า → **รอ E11** (story นี้แนบไฟล์สัญญาได้เท่านั้น)

**คำตอบเจ้าของ (2026-10-03) — D6 (D-44):** *(ถูกแทนด้วย D-58 ข้างล่าง)*
- ~~ลบโซน/สวนที่ยังมีรายการหักเงินของคนกรีด → ไม่ให้ลบ จนกว่าจะยกเลิก (void) รายการหักก่อน~~
- ~~เทสต์เดิม `src/core/soft-delete.test.ts` ต้องเปลี่ยน~~ — "โซน" ในโค้ดเดิม = สวนใน MVP (D-43)

**คำตอบเจ้าของ (2026-10-03) — คำถาม A, UX e03 Q7–Q9 (D-58, D-65):**
- ลบสวน → **ลบ (กู้คืนได้) ได้เสมอ** การขายเก่ายังนับเข่งเดิม ส่วนแบ่งไม่หาย; กันเงินติดลบด้วยเพดานหัก (D-18) + ธงหักเกิน (D-61) แทน D-44
- Q7 พื้นที่ → **ไม่บังคับ** ("ไม่ทราบ")
- Q8 พื้นที่วันเดียวกันสองรายการ → **ใช้รายการล่าสุด**
- Q9 ลบสวน → **จุดชั่งหายตาม**
- ไฟล์สัญญาเก็บในเครื่อง อัปโหลดรอ Blaze (D-48); GPS ใช้กับการ์ดอากาศ (D-51)
