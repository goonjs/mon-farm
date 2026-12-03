# Story E03-S03: จุดชั่ง (= กอง) และโครงสร้างตั้งต้น

Status: Review (ทีม dev 15 2026-12-03 ตรวจบน dev c216be4: สอง "ยังขาด" ด้านล่างทำแล้ว — เตือนลบจุดที่การขายเปิดอยู่ใช้ #333 (`openSalesAtPoint`, เทสต์ vitest/jest ผ่าน, ภาพ build ตรง mockup pD2 ยกเว้นรูปปุ่ม: build เป็นปุ่มมนเต็ม + ไอคอนถังขยะ ม็อกอัพเป็นสี่เหลี่ยมมุมมน) · ปุ่มตัวช่วยแสดงตลอดตามคำตอบ `E03-q-seed-button-always` · ที่เหลือ: รีวิวอิสระระดับสตอรี่) · ก่อนหน้า: Review (ทีม dev 11 2026-12-02 `chore/e03-s03-remove-old-farm-store`: ลบ `src/store/farm.ts`/`farm.native.ts`/`farm.web.ts`/`farm-memory.ts`/`farm.test.ts` ตามคำเจ้าของ `answers/E03-q-cleanup-old-code` saved_at 2026-12-01T07:00:42.872Z คำต่อคำ: "ก · (แนะนำ) ลบได้ — แอปเบาลงและทีมไม่สับสน ส่งให้คุณกดรวมงานเองตามกฎ" · PR ลบไฟล์เป็น PR สำคัญ เจ้าของกด merge เอง · ยังขาด: AC ลบจุดที่การขาย Draft ใช้ — หน้าจุดชั่งยังไม่เตือนว่าการขายที่เปิดอยู่ต้องเลือกจุดใหม่ (ฝั่งการขายมีแล้ว) · AC ปุ่มตัวช่วยตั้งค่าแสดงตลอด และแผนเทสต์ยังไม่ได้ไล่) · เดิม: Review (ค) ต้องเขียนโค้ดเพิ่ม: ลบ `src/store/farm.ts`/`farm.native.ts`/`farm.web.ts`/`farm-memory.ts`/`farm.test.ts` (ยังอยู่บน dev f7b42ac ไม่มีผู้ใช้นอกกันเอง) — ต้องขอเจ้าของยืนยันการลบไฟล์ก่อนตาม AC; AC ลบจุดที่การขาย Draft ใช้ ยังไม่พบคำยืนยันตอนลบในหน้าจุดชั่ง (ฝั่งการขายมีแล้ว) · เดิม: Review (เจ้าของตกลง AC 2026-10-03 · คัดแยก 2026-11-30: สร้างแล้วใน #79/#82 (`points-screens.tsx`, `points-wizard.tsx`) · ขาด: ตรวจ AC ทีละข้อ, AC ลบ `src/store/farm*.ts` ยังไม่ทำ, รีวิวอิสระระดับสตอรี่)
Weight: 0.67

## Context

- Epic: `docs/epics/e03-master-data.md`
- PRD: MD-3, MD-2 (โซนไม่บังคับ), SALE-5 · D-58, D-63, D-64, D-65
- แทนที่: S27 farm profile (`src/store/farm*.ts`, `src/app/farm-profile.tsx`) — โซน+กองในเครื่อง → สวน+จุดชั่งที่ sync; คงกฎ id ถาวร (S27 Decision 1)
- ขึ้นกับ: E03-S02 (สวน), E01-S09 (ดึงข้อมูลกลุ่มครั้งแรก — ใช้ตัดสินว่าแสดงปุ่มโครงสร้างตั้งต้นหรือไม่)
- การมอบหมายคนกรีดตั้งต้น (แดง/นัด) **อยู่ E03-S05** ไม่อยู่ใน story นี้ — เพื่อตัดวง S03 ↔ S05 (S05 ขึ้นกับ S03 ทางเดียว)
- ผูกจุดชั่งกับโซน **ไม่อยู่ใน story นี้** — โซนเลื่อนออกจากลำดับแรกพร้อม E03-S04 (D-64)

## คำอธิบาย

จุดชั่งเป็น entity เดียวของสถานที่จริง (ไม่มี entity "กอง" แยก) อยู่ใต้สวน ใช้ซ้ำทุกการขาย
พร้อมปุ่มสร้างโครงสร้างตั้งต้นของสองสวน โดยให้เจ้าของใส่ชื่อเอง

## Acceptance criteria

- [x] สร้าง / แก้ชื่อ / ลบ (กู้คืนได้) จุดชั่งใต้สวนได้ (MD-3, D-65) — ✓ `src/core/master.ts` + `master.test.ts` "creates, renames, deletes and restores a point; its id is stable"; v2-farm-places.test "renames and soft-deletes a point", "a deleted point can be restored" on dev f7b42ac; #79
- [x] id จุดชั่งถาวร ใช้ซ้ำข้ามการขาย; ลบแล้วการขายเก่ายังอ้างถึงได้ (MD-3) — ✓ master.test "its id is stable"; v2-sale-weigh.test "a point deleted while the sale is open must be replaced…" on dev f7b42ac
- [x] **ชื่อจุดซ้ำในสวนเดียวกันไม่ได้** — ข้อความไทยบอกเหตุ ไม่บันทึก; สวนต่างกันใช้ชื่อเดียวกันได้ (D-65) — ✓ `pointNameTaken` + master.test "a name is taken only within the same farm (D-65 Q10)"; v2-farm-places.test "refuses a name already used in that farm" on dev f7b42ac
- [x] จุดชั่งไม่มีค่า tare/น้ำหนักเข่งของตัวเอง — ใช้ค่ากลุ่ม (MD-7) และเปลี่ยนได้ตอนชั่งต่อการขาย/จุด — ✓ `PointRecord` ไม่มีช่อง tare/น้ำหนัก (`src/core/master.ts`), คู่น้ำหนักเป็นค่ากลุ่ม `saleSettings` + v2-farm-settings.test on dev f7b42ac
- [x] **ตัวช่วยตั้งค่าจุดชั่งแบบทั่วไป** (D-73): เลือกสวน → เลือกคนกรีด → ใส่จำนวนจุดต่อคน → ใส่ชื่อจุด (บังคับ ไม่มีชื่อแต่งขึ้น) → สร้างทีเดียว; **ห้ามมีรูปทรง/ชื่อของฟาร์มใดใน code หรือ seed** — ✓ `planStarterPoints` + master.test "one point per name the user typed…", "every name is required — nothing is made up"; v2-farm-places.test "farm → tappers → how many → names" on dev f7b42ac; #82
- [x] ปุ่มตัวช่วยตั้งค่าจุดชั่ง (โครงสร้างตั้งต้น) **แสดงตลอด** — เป็นปุ่มรองเมื่อกลุ่มมีจุดชั่งแล้ว · ปุ่ม "สร้าง" ในตัวช่วยรอเครื่องนี้ดึงข้อมูลกลุ่มครั้งแรกก่อน (กันสร้างซ้ำ) แต่รอไม่เกิน ~20 วินาที — ออฟไลน์ / sync ผิดพลาด / เกินเวลา → สร้างได้พร้อมคำเตือนว่าชื่ออาจซ้ำกับเครื่องอื่น (E01-S09 · first-pull.ts) — แก้ AC ตามเจ้าของตอบ `answers/E03-q-seed-button-always` saved_at 2026-12-02T12:13:17.421Z คำต่อคำ: "ก · (แนะนำ) แสดงตลอดตามแอปตอนนี้ · ทีมแก้ข้อตกลงเดิมให้ตรงแอป ไม่ต้องแก้หน้าจอ" · เดิม: ปุ่มโครงสร้างตั้งต้น แสดงเฉพาะเมื่อกลุ่มยังไม่มีจุดชั่งเลย และเครื่องนี้ดึงข้อมูลกลุ่มครั้งแรกเสร็จแล้ว (กันสร้างซ้ำบนเครื่องที่ยังไม่เห็นจุดของเครื่องอื่น) — ✓ (ไล่ทีละส่วน ทีม dev 11 2026-12-02) แสดงตลอด: jest `v2-farm-places.test.tsx` "offers the set-up helper while the group has farms but no points", "keeps the helper on the points list when points already exist" · ปุ่มรองเมื่อมีจุดแล้ว: jest ใหม่ "the helper button is the main one with no points yet, and a secondary one once points exist" (แดงเมื่อปุ่มเป็นปุ่มหลักเสมอ) · รอดึงครั้งแรก: ชุด "first pull (E01-S09…)" "while sync is running … creates nothing", "creates once the first pull has finished" · ไม่เกิน ~20 วินาที (`GRACE_MS = 20_000`): "after the grace period without a first pull it stops waiting and says it cannot sync" แล้วสร้างได้ · ออฟไลน์: "offline on a first launch is never a trap: says so, and creates anyway" · sync ผิดพลาด: "a sync error … says it cannot sync and lets the person go on"
  หมายเหตุ M1: เงื่อนไขรอดึงข้อมูลครั้งแรกมีแล้ว (v2-farm-places.test "first pull (E01-S09…)") แต่ #82 "repeatable farm helper" ทำให้ตัวช่วย **ยังอยู่เมื่อมีจุดแล้ว** (v2-farm-places.test "keeps the helper on the points list when points already exist", "can be used again on a farm that has points") → ข้อ "แสดงเฉพาะเมื่อยังไม่มีจุด" ล้าสมัย
- [x] จุดชั่งไม่เก็บสต็อก — เป็นสถานที่ ไม่ใช่กองยางคงค้าง (SALE-5) — ✓ `PointRecord` (`src/core/master.ts`) มีแค่ id/สวน/ชื่อ/สถานะลบ ไม่มีสต็อก on dev f7b42ac
- [x] ลบจุดชั่งที่การขายที่ยังเปิดอยู่ (Draft) ใช้อยู่ → ยืนยันพร้อมบอกว่าการขายนั้นต้องเลือกจุดใหม่; ในการขายนั้น **ต้องเลือกจุดใหม่** ก่อนชั่งต่อ และตัวเลือกมีทาง **สร้างจุดใหม่ได้ทันที** (D-65) — ✓ (ทีม dev 11 2026-12-02 `feature/e03-s03-point-delete-warn`) หน้าจุดชั่ง: แผ่นยืนยันลบเพิ่มกล่องเตือน "การขายที่ยังเปิดอยู่ {n} รายการกำลังชั่งที่จุดนี้ · การขายนั้นต้องเลือกจุดใหม่ก่อนชั่งต่อ" เฉพาะเมื่อมีการขายเปิดอยู่ชั่งที่จุดนั้น (`openSalesAtPoint` ใน `src/core/sale-list.ts`) ไม่ขวางการลบ · vitest `sale-list.test.ts` "openSalesAtPoint…" (แดงก่อน: ยังไม่มีฟังก์ชัน) · jest `v2-farm-places.test.tsx` "the delete sheet warns only when an open sale is weighing at the point" (แดงก่อน) · Playwright `v2-farm.spec.ts` "E03-S03: the point delete sheet warns…" ออฟไลน์ 390×844 textFit ว่าง · ฝั่งการขาย: jest `v2-sale-weigh.test.tsx` "a point deleted while the sale is open must be replaced before weighing on" (แผ่น `point-gone` → เลือกจุดเดิมที่มี) และ "a deleted point can be replaced by a new one made right there; the sale goes on at it (E03-S03)" (`gone-new` → แผ่นสร้างจุด → ใส่ชื่อ → สร้างในสวนเดิม คนกรีดเดิม → การขายไปต่อที่จุดใหม่; แดงเมื่อ `gone-new` ไม่เปิดแผ่น · เพิ่มตามรีวิว PR 333 B1) · ม็อกอัพ `docs/ux/mockups/e03-s03-point-delete-warn.html` pD1/pD2 · ภาพ `docs/ux/screenshots/v2/e03-s03-point-delete-warn/` (before/after/mockup)
- [x] ลบจุดชั่ง (หรือสวนของมัน — E03-S02) ได้เสมอ ไม่ขวางเพราะรายการหักเงินคนกรีด (D-58) — ✓ ไม่มี `src/core/delete-guard.ts` บน dev f7b42ac; v2-farm-places.test "renames and soft-deletes a point"
- [x] หน้า farm profile เดิม (S27) ถูกแทนด้วยหน้าจัดการสวน/จุดชั่ง ใต้ ☰ → "ข้อมูลฟาร์ม"; ลบ `src/store/farm*.ts` เมื่อไม่มีผู้ใช้ (ขอยืนยันก่อนลบไฟล์) — ✓ หน้าจัดการสวน/จุดชั่งอยู่ใต้ ☰ → "ข้อมูลฟาร์ม" (`src/v2/farm/farm-hub.tsx`, jest `v2-home.test.tsx` "picking an item closes the menu and opens the screen") · ลบไฟล์ 5 ไฟล์แล้ว (ทีม dev 11 2026-12-02) หลังเจ้าของยืนยัน `E03-q-cleanup-old-code` (ด้านล่าง): ก่อนลบ ไม่มีไฟล์ไหน import (grep ทั้ง `src` `app` `e2e` `scripts`) · หลังลบ tsc · eslint · vitest 1783 · jest 1455 · `build:web` · e2e `v2-store.spec.ts` 10/10 ผ่าน · ไม่ได้แตะข้อมูลที่ค้างในเครื่องผู้ใช้ (คีย์ `mon-farm:farm-profile` บนเว็บ ตาราง `farm_zones`/`farm_piles` บน Android) ยังอยู่เฉย ๆ ไม่มีใครอ่าน

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E03-q-cleanup-old-code` 2026-12-01T07:00:42.872Z: "ก · (แนะนำ) ลบได้ — แอปเบาลงและทีมไม่สับสน ส่งให้คุณกดรวมงานเองตามกฎ"
  → เจ้าของยืนยันการลบ `src/store/farm.ts`/`farm.native.ts`/`farm.web.ts`/`farm-memory.ts`/`farm.test.ts` ตาม AC · PR ที่ลบเป็น PR สำคัญ (ลบไฟล์) เจ้าของกดรวมเอง · บันทึกนี้ยังไม่ลบอะไร

## Offline / sync

- สร้าง/แก้/ลบออฟไลน์ได้ Pending Sync; ทุกเครื่องในกลุ่มเห็นจุดชั่งชุดเดียวกันหลัง sync
- สองเครื่องสร้างจุดชื่อเดียวกันในสวนเดียวกันตอนออฟไลน์ (รวมกดโครงสร้างตั้งต้นทั้งสองเครื่อง) → หลัง sync เก็บไว้ทั้งคู่ **ติดธงชื่อซ้ำ** ให้เจ้าของแก้ชื่อหรือลบ (กู้คืนได้) ไม่รวมเองเงียบ ๆ (D-65)
- ลบจุดที่อีกเครื่องกำลังชั่งในการขายที่เปิดอยู่ → เครื่องนั้นเห็นหลัง sync และต้องเลือกจุดใหม่ตาม AC ข้างบน

## Test plan

- [x] Vitest: projection จุดชั่ง (สร้าง แก้ ลบ/กู้คืน); ชื่อซ้ำในสวนเดียวกัน → ถูกปฏิเสธ, คนละสวน → ได้; ตัวช่วยสร้างจุดตามจำนวนที่ผู้ใช้ใส่ต่อคนกรีด (หลายสวน/หลายคน) และไม่มีค่าฟาร์มใดฝังใน code — ✓ `master.test.ts` "creates, renames, deletes and restores a point; its id is stable", "a name is taken only within the same farm, and only by a point still shown (D-65 Q10)", "planStarterPoints — the generic wizard (D-73)" ("one point per name the user typed…", "every name is required — nothing is made up")
- [x] Vitest: event สร้างชื่อซ้ำจากสองเครื่อง → ทั้งคู่อยู่ + ธงชื่อซ้ำ; แก้ชื่อแล้วธงหาย — ✓ `master.test.ts` "two devices adding the same name offline: both kept and flagged; a rename clears the flag"
- [x] **ล้าสมัยตาม AC ปุ่มแสดงตลอด** (#323, เจ้าของ `E03-q-seed-button-always`) — ไม่ใช่ "ผ่าน" · เทสต์แทนตามกติกาใหม่เป็น jest ดูหลักฐานที่ AC "ปุ่มตัวช่วยตั้งค่าจุดชั่ง … แสดงตลอด" ด้านบน (รีวิว PR 333 N2) · เดิม: Vitest: เงื่อนไขแสดงปุ่มโครงสร้างตั้งต้น (มีจุดแล้ว / ยังไม่ดึงครั้งแรก → ไม่แสดง)
  หมายเหตุ 2026-12-02: เงื่อนไขตาม AC ใหม่ (แสดงตลอด · ปุ่มสร้างรอดึงครั้งแรกไม่เกิน ~20 วินาที แล้วสร้างได้พร้อมคำเตือน) — เทสต์เดิม v2-farm-places "keeps the helper on the points list when points already exist" และชุด first pull (E01-S09) รวม `src/__tests__/v2-farm-places.test.tsx:650` "after the grace period without a first pull it stops waiting and says it cannot sync" ครอบคลุมอยู่ (รีวิว B1 #323) ยังไม่ติ๊กจนตรวจทีละข้อ
- [x] Vitest: การขาย Draft ที่จุดถูกลบ → ต้องเลือกจุดใหม่ — ✓ vitest `sale-list.test.ts` "openSalesAtPoint — open sales weighing at a point now" · jest `v2-sale-weigh.test.tsx` "a point deleted while the sale is open must be replaced before weighing on"
- [x] jest-expo: หน้าจัดการจุดชั่ง, ปุ่มโครงสร้างตั้งต้นบังคับใส่ชื่อ, ตัวเลือกจุดใหม่มีปุ่มสร้างจุด — ✓ `v2-farm-places.test.tsx` "lists every point under its farm…", "farm → tappers → how many → names…" (ไม่ใส่ชื่อ → `wizard-missing` ไม่สร้าง) · ตัวเลือกจุดใหม่มีปุ่มสร้างจุด: `gone-new` ในแผ่น `point-gone` (`counter-screen.tsx`) ทดสอบใน `v2-sale-weigh.test.tsx` "a deleted point can be replaced by a new one made right there; the sale goes on at it (E03-S03)"
- [x] Playwright: สร้างโครงสร้างตั้งต้นออฟไลน์ (หลังดึงครั้งแรก) (เช่น 2 สวน 3 คน) → reload → จุดครบตามที่ใส่ — ✓ `e2e/v2-farm.spec.ts` "/ → splash → home → farm settings: add and edit everything offline, still there after a reload": ตัวช่วยออฟไลน์ 1 สวน 2 คน (แดง 2 จุด นัด 1 จุด) → "3 จุดชั่ง" → reload → จุดยังอยู่ (ตัวอย่างในแผน "2 สวน 3 คน" เป็นแค่ตัวอย่าง)

## Verification

## Dev notes

## Code review

- ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`), #82 (`c48871d`), #90 (`0b2d482`) และ #54/#55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)
- `src/core/master.test.ts` มี describe "review fixes (independent review 2026-10-09)" แต่ไม่มีลิงก์ ไม่มี session ผู้รีวิว และไม่มี commit ที่รีวิว → ไม่นับเป็นรีวิวของสตอรี่นี้

## QA notes

## คำถามเจ้าของ

- ค่า tare / น้ำหนักสุทธิ ที่เคยตั้งต่อกองใน S27: ตอนนี้เป็นค่าตั้งต้นของกลุ่ม (MD-7) — จุดชั่งต้องจำค่าเฉพาะของตัวเองด้วยไหม (a) ไม่ต้อง ใช้ค่ากลุ่ม + เปลี่ยนรายการขาย/รายจุดตอนชั่ง · (b) จุดชั่งมีค่าเริ่มต้นของตัวเองได้

**คำตอบเจ้าของ (2026-10-03):**
- ค่าต่อจุดชั่ง → **ไม่ต้อง ใช้ค่ากลุ่ม** เปลี่ยนได้ตอนชั่งต่อการขาย/จุด

**คำตอบเจ้าของ (2026-10-03) — UX e03 Q10, Q11, Q22 (D-63, D-64, D-65):**
- Q10 ชื่อจุดซ้ำในสวนเดียวกัน → **ไม่ได้**
- Q11 การมอบหมายตั้งต้นเริ่มวันไหน → **ไม่ระบุวันเริ่ม** (อยู่ E03-S05)
- Q22 ลบจุดที่การขายเปิดอยู่ใช้ → **ต้องเลือกจุดใหม่ และสร้างจุดได้ทันที**
- โซนเป็นอิสระ ไม่บังคับ → การผูกจุดกับโซนเลื่อนไปพร้อม E03-S04

**คำถามค้าง:**
- ✅ (เจ้าของตอบ 2026-10-03) ลบจุดที่การขายเปิดอยู่ใช้: **เข่งที่ชั่งไปแล้ว** ที่จุดนั้นในการขายนี้ (a) ย้ายไปจุดใหม่ที่เลือก · (b) คงไว้ที่จุดเดิม (แสดงว่าจุดถูกลบ) แล้วชั่งต่อที่จุดใหม่ → **ถามทุกครั้ง** ตอนลบ ว่าจะคงเข่งไว้ที่จุดเดิม (แสดง "ลบแล้ว") หรือย้ายไปจุดใหม่ (D-67)
