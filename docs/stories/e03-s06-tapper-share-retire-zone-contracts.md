# Story E03-S06: ส่วนแบ่งรายคนกรีด + เลิกใช้สัญญาต่อโซนและ `basis`

Status: Review (ค ถอดสัญญาต่อโซนแล้วใน `fix/e03-s06-remove-zone-contract` ทีม dev 15 · เจ้าของตอบ `E03-q-zone-contract-legacy` 2026-12-02T14:28:43.268Z: "ข · ถอดหมด — ผมรู้ว่าไม่มีการขายแบบกองเก่าที่ใช้สัญญาต่อโซนในข้อมูลจริง (ถ้ามีจะคิดใหม่ตามค่าตั้งต้น)" · เปลี่ยน schema = PR สำคัญ เจ้าของกด merge เอง) · เดิม: Review (เจ้าของตกลง AC 2026-10-03 · คัดแยก 2026-11-30: ส่วนแบ่งรายคนสร้างแล้วใน #79 (`shares-screens.tsx`, `shareOn`) · ขาด: ตรวจ AC, รีวิวอิสระ)
เงื่อนไขไปขั้นถัดไป: review → ready: รีวิวอิสระผ่านบน head + CI เขียว · ผู้รีวิว · ready → merged: เจ้าของบอก merge ใน chat (PR สำคัญ: event-log schema) · เจ้าของ
Weight: 0.67

## Context

- Epic: `docs/epics/e03-master-data.md`
- PRD: MD-8, D-12 · D-30, D-58, D-63
- เลิกใช้: S15 — `zone_contract_set`, `zone_contract_cleared`, `Zone.contract` และ `split_set.basis` ใน `src/core/types.ts`, `project.ts`; การ์ดสัญญาต่อโซน/split ใน `src/app/sale/[id]/setup.tsx` (S6)
- `src/core/delete-guard.ts` (E01-S16, กติกา D-44) ถูกลบแล้วใน E06-S07 (D-58) — story นี้ไม่ต้องแตะ guard
- `settle()` อ่านส่วนแบ่งจากข้อมูลหลัก = งานของ **E05-S01**; story นี้ให้แค่ฟังก์ชัน "ส่วนแบ่ง ณ วันที่"
- ขึ้นกับ: E03-S01, E03-S05

## คำอธิบาย

ส่วนแบ่ง เจ้าของ/คนกรีด ตั้งรายคนกรีดแบบมีช่วงเวลา ค่าเริ่มต้น 50/50 คิดจากมูลค่าขายรวม (gross)
และเอาสัญญาต่อโซนกับช่อง `basis` ที่ไม่ได้ใช้ออกจากโค้ด

## Acceptance criteria

- [x] ตั้งส่วนแบ่งต่อคนกรีด มีวันที่มีผล; ไม่ได้ตั้ง = 50/50 (MD-8) — ✓ `shareOn` + master.test "50/50 by default, flagged as the default", "a share from a date applies from that day on" on dev f7b42ac; #79
- [ ] เลือกส่วนแบ่งด้วยปุ่มสำเร็จรูป 50/50, 60/40, 70/30 หรือกำหนดเองเป็น % จำนวนเต็ม; ค่าเริ่มต้น 50/50 (MD-8)
  หมายเหตุ M1: v2 มีแค่ 50/50 กับ กำหนดเอง (ไม่มี 60/40, 70/30) — `src/v2/farm/shares-screens.tsx` อ้าง "owner comment 2026-10-05" แต่ในไฟล์สตอรี่ไม่มีคำพูดเจ้าของพร้อมวันที่ → ข้อนี้อาจล้าสมัย รอหัวหน้าทีมยืนยัน
  **superseded by PRD D-78** (ส่วนปุ่ม 60/40, 70/30) — `docs/prd.md` D-78 (คอมเมนต์เจ้าของบน mockup v1.1.0, 2026-10-05) คำต่อคำ: "**เปลี่ยนข้อกำหนด:** ตัวเลือกส่วนแบ่งเหลือ "50/50" และ "กำหนดเอง"" · เป็นบันทึกใน PRD ไม่ใช่ `answers/…` บนแดชบอร์ด · ตอบข้อสงสัยของหมายเหตุ M1 (ข้อ AC นี้ไม่แก้คำ)
- [x] กำหนดเอง: **พิมพ์ฝั่งคนกรีด** (ตัวเลขที่ตกลงกับคนกรีด) รับเฉพาะ % จำนวนเต็ม 0–100; ฝั่งเจ้าของ = 100 − ค่าที่ใส่; ค่าไม่ใช่จำนวนเต็มหรือนอกช่วง → ข้อความไทยบอกเหตุ ไม่บันทึก (D-63) — ✓ `parseTapperPct` + master.test "custom: the tapper side, a whole number 0–100"; v2-farm-settings.test "custom takes the tapper's whole percent, shows the owner's" on dev f7b42ac
- [x] วันที่มีผล **ย้อนไปก่อนการขายที่ Completed ล่าสุดของคนกรีดนั้นไม่ได้** — ข้อความไทยบอกวันที่เร็วที่สุดที่ใช้ได้ (D-63) — ✓ `shareFromAllowed`/`earliestShareDay` + master.test "the start day must be after the tapper's latest closed sale"; v2-farm-settings.test "refuses a start on or before…naming the first day allowed" on dev f7b42ac
- [x] ฟังก์ชัน "ส่วนแบ่งของคนกรีด X ณ วันที่ Y" คืนค่าที่มีผลวันนั้น; เปลี่ยนส่วนแบ่งไม่กระทบการขายก่อนวันที่มีผล — ✓ `shareOn` + master.test; point-settle.test "uses the share in force on the sale day", "a share starting after the sale day does not apply" on dev f7b42ac
- [x] คิดจาก gross เสมอ; ไม่มีตัวเลือก `basis` ทั้งใน event, state และ UI (D-12) — ✓ `split_set` ไม่มี `basis` แล้ว (`src/core/types.ts`) on dev f7b42ac
- [x] ลบ `zone_contract_set` / `zone_contract_cleared` / `Zone.contract` และ test ที่เกี่ยวข้อง; `delete-guard.ts` และเทสต์ D-44 ถูกเอาออกแล้วใน E06-S07 (ลบสวน/จุดได้เสมอ — D-58) — ✓ `fix/e03-s06-remove-zone-contract`: ไม่มี `zone_contract_*`/`ZoneContract`/`Zone.contract`/`withZoneContract` ใน `src/` แล้ว (เหลือแค่ในคอมเมนต์และ legacy test) · legacy-zone-contract-events.test "settles on the sale default split, the same figures as without them" (แดงก่อนแก้)
- [x] หน้า setup ไม่มีการ์ด split และสัญญาต่อโซนอีก — ✓ ไม่มีหน้า setup เดิม (`src/app/sale/[id]/setup.tsx`) บน dev f7b42ac; หน้าเริ่มการขาย v2 `src/v2/sale/start-screen.tsx` ไม่มีการ์ด split/สัญญา
- [x] หน้าคนงาน (E03-S01) แสดงส่วนแบ่งปัจจุบันและประวัติ — ✓ `people-screens.tsx` share-summary → `/v2/share/<id>` ที่ใช้ `shareHistory` (`shares-screens.tsx`); v2-farm-people.test "…the share" on dev f7b42ac
- [x] วันที่มีผลของส่วนแบ่ง **ต้องหลังวันของการขายที่ปิดแล้ว** (วันเดียวกันไม่ได้ — ต้องเคลียร์กับคนกรีดเก่ายุ่ง) เริ่มได้วันถัดไป (F17) (D-74) — ✓ master.test "…the same day is not allowed (D-74 F17)"; v2-farm-settings.test "refuses a start on or before" on dev f7b42ac

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E03-q-cleanup-old-code` 2026-12-01T07:00:42.872Z: "ก · (แนะนำ) ลบได้ — แอปเบาลงและทีมไม่สับสน ส่งให้คุณกดรวมงานเองตามกฎ"
  → เจ้าของยืนยันการถอด `zone_contract_set`/`zone_contract_cleared`/`Zone.contract`/`basis` ตาม AC · เปลี่ยนรูปแบบ event log จึงเป็น PR สำคัญ เจ้าของกดรวมเอง · บันทึกนี้ยังไม่ถอดอะไร

## คำตอบเจ้าของ 2026-12-02 (แดชบอร์ด `answers/…`) — บันทึกเท่านั้น ทีม dev 12 กำลังทำโค้ด

- `E03-q-share-backdate-gap` 2026-12-02T14:27:26.542Z: "ก · (แนะนำ) แก้ใน V1: กฎส่วนแบ่งนับการขายแบบจุดชั่งที่ปิดแล้วด้วย (หน้าส่วนแบ่งบอกวันที่เลือกได้เหมือนหน้าคนกรีด) — คุณกด merge เอง"
  → ช่องโหว่ที่ทีม dev 12 เจอ: กฎ "วันที่มีผลต้องหลังการขายที่ปิดแล้ว" (AC ข้อ 4 และข้อสุดท้าย) ดูแค่การขายแบบเก่า (สัญญาต่อโซน) · แก้ใน V1 ให้นับการขายแบบจุดชั่งที่ปิดแล้วด้วย และหน้าส่วนแบ่งบอกวันที่เลือกได้ (เหมือนหน้าคนกรีด E03-S05, PR #335) · เรื่องเงิน เจ้าของกด merge เอง · ข้อ AC ไม่แก้คำ (คำเดิมถูกอยู่แล้ว โค้ดไม่ครบ) · ติ๊ก ✓ ที่สองข้อนั้นอ้างเทสต์ของการขายแบบเก่า ต้องมีเทสต์ของการขายแบบจุดชั่งด้วย
  → PR แก้ (ทีม dev 12): `lastClosedSaleDay` นับการขายแบบจุดชั่งที่ปิดแล้ว ที่คนกรีดนั้นเป็นเจ้าของจุดที่ชั่ง ณ วันขาย · หน้าส่วนแบ่งบอกวันขายที่ปิดและวันแรกที่เลือกได้ทันทีที่วันเริ่มเร็วเกิน (ไม่ต้องกดบันทึกก่อน) · PR สำคัญ เจ้าของกด merge เอง
- `E03-q-zone-contract-legacy` 2026-12-02T14:28:43.268Z: "ข · ถอดหมด — ผมรู้ว่าไม่มีการขายแบบกองเก่าที่ใช้สัญญาต่อโซนในข้อมูลจริง (ถ้ามีจะคิดใหม่ตามค่าตั้งต้น)"
  → AC "ลบ `zone_contract_set` / `zone_contract_cleared` / `Zone.contract`" ถอดหมด ไม่เก็บตัวอ่านแบบอ่านอย่างเดียว · การขายแบบกองเก่า (ถ้ามี) คิดใหม่ตามค่าตั้งต้น · เปลี่ยน schema = PR สำคัญ เจ้าของกด merge เอง · ลำดับ (จากคำถาม): แก้ช่องโหว่ส่วนแบ่งก่อน แล้วค่อยถอด
  → ทีม dev 12: ถอดใน PR แยก ถัดจาก PR แก้ช่องโหว่

## Offline / sync

- ตั้งส่วนแบ่งออฟไลน์ได้ Pending Sync
- ส่วนแบ่งเป็นตัวเลขเงิน: แก้ซ้อนจากสองเครื่อง → Conflict เสมอ ห้าม last-write-wins (SYNC-4, D-30); ระหว่าง Conflict ปิดการขาย/สรุปเงินที่ได้รับผลไม่ได้ (D-29)
- เครื่องออฟไลน์ตั้งส่วนแบ่งย้อนไปก่อนการขายที่อีกเครื่องเพิ่ง Completed (ยังไม่ sync) → ติดธงให้เจ้าของแก้วันที่ การขายที่ปิดแล้วคงส่วนแบ่งเดิมจนกว่าจะแก้ (D-67)

## Test plan

- [ ] Vitest: ส่วนแบ่ง ณ วันที่ (ค่าเริ่มต้น 50/50, หลังเปลี่ยน, ก่อนเปลี่ยน); วันที่มีผลก่อนการขาย Completed ล่าสุด → ถูกปฏิเสธ
- [ ] Vitest: กำหนดเอง ใส่ฝั่งคนกรีด 45 → เจ้าของ 55; 45.5 / 101 / −1 → ถูกปฏิเสธ
- [ ] Vitest: types ไม่มี `basis` / `zone_contract_*` (compile ผ่าน, test เก่าถูกแทน); ลบสวน/จุดที่คนกรีดมีรายการหัก → ไม่ถูกขวาง (D-58)
- [ ] jest-expo: ฟอร์มส่วนแบ่งต่อคนกรีด — ปุ่ม 50/50, 60/40, 70/30, กำหนดเอง (ฝั่งคนกรีด, จำนวนเต็ม), ค่าผิดถูกปฏิเสธ
  หมายเหตุ: ปุ่ม 60/40, 70/30 ในข้อเทสต์นี้ superseded by PRD D-78 (ดู AC) (ไม่แก้คำ)

## Verification

- 2026-12-02 (dev team 12, `fix/e03-s06-share-closed-point-sales`) — ช่องโหว่กฎส่วนแบ่ง: `lastClosedSaleDayForTapper` (`src/core/point-closed.ts`) + point-closed.test; master-store.test "a closed point sale holds back the share of the tapper who owned the point that day" (แดงก่อนแก้); v2-farm-settings.test "shows the closed sale and the first day allowed as soon as the day is too early" (แดงก่อนแก้); Playwright `e2e/v2-farm.spec.ts` "E03-S06 share after a closed point sale" ออฟไลน์ 390×844 → reload ยังอยู่ · ตรงกับ mockup farm v1.1.0 ภาพ 17 (ช่องวันที่ขอบแดง + ข้อความ) · การขายแบบกองยังอ่านจากสัญญาต่อโซนจนกว่า PR ถอดจะเข้า

- 2026-12-03 (dev team 15, `fix/e03-s06-remove-zone-contract`) — ถอดสัญญาต่อโซน: เอา `zone_contract_set`/`zone_contract_cleared` ออกจาก `SysPayload`, `Zone.contract`/`ZoneContract` ออกจาก state, fold ใน `project.ts`, `MONEY_SYS` ใน `sale-status.ts`, ข้อความ `log.zoneContractSet/Cleared` (th/en) · `settle()` ของการขายแบบกองใช้ `split_set` ของการขายทุกโซน ไม่ระบุคนกรีด (`perWorker` ว่าง) · `MasterStore.lastClosedSaleDay` เหลือแค่การขายแบบจุดชั่ง · log เก่าที่ยังมี event สองตัวนี้ อ่านผ่านไม่ throw และคิดเงินเท่ากับ log ที่ไม่มี (`src/core/legacy-zone-contract-events.test.ts`, แดง 2/3 ก่อนแก้) · ผล: tsc ผ่าน, eslint 0, vitest 1795/1795, jest 1465/1465, Playwright phone-portrait ทั้งชุด 342 ผ่าน 6 ข้าม (ใช้ config ชั่วคราวไม่ commit ชี้ `/opt/pw-browsers/chromium`) · ไม่มีหน้าจอเปลี่ยน
  - ช่องที่ยังเปิด: การขายแบบกองเก่าที่มีแต่สัญญาต่อโซน ไม่มี `split_set` → `settle()` ปฏิเสธ (FR-8.5) หน้าจอไม่แสดงเงิน แทนที่จะคิด 50/50 · แอปปัจจุบันไม่เขียน `split_set` แล้ว · เจ้าของบอกไม่มีข้อมูลแบบนี้ในของจริง

## Dev notes

## Code review

- ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`), #82 (`c48871d`), #90 (`0b2d482`) และ #54/#55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)
- `src/core/master.test.ts` มี describe "review fixes (independent review 2026-10-09)" แต่ไม่มีลิงก์ ไม่มี session ผู้รีวิว และไม่มี commit ที่รีวิว → ไม่นับเป็นรีวิวของสตอรี่นี้

## QA notes

## คำถามเจ้าของ

- ค่าส่วนแบ่งที่เลือกได้: (a) % จำนวนเต็มใดก็ได้ · (b) รายการ 50/50, 60/40, 70/30 (แบบเดิม)
- การขายเก่าในเครื่องที่ใช้ `zone_contract_set` (ถ้าเก็บไว้ ดู E03-S01): อ่านย้อนหลังได้ หรือทิ้ง

**คำตอบเจ้าของ (2026-10-03):**
- การขายเก่าที่ใช้ `zone_contract_set` → ไม่มีแล้ว (E03-S01: เริ่มใหม่ ทิ้งของเดิม)
- ค่าส่วนแบ่งที่เลือกได้ → ปุ่มสำเร็จรูป 50/50, 60/40, 70/30 + กำหนดเองเป็น % จำนวนเต็ม (ค่าเริ่มต้น 50/50 ตาม PRD MD-8)

**คำตอบเจ้าของ (2026-10-03) — UX e03 Q17, Q18, Q23 + คำถาม A (D-63, D-29, D-58):**
- Q17 กำหนดเอง → **พิมพ์ฝั่งคนกรีด**
- Q18 เปลี่ยนส่วนแบ่งย้อนไปก่อนการขายที่ Completed → **ไม่ได้**
- Q23 Conflict ในส่วนแบ่ง → **ขวางการปิด/สรุปเงิน** (D-29)
- ลบสวน/โซนได้เสมอ → `delete-guard.ts` เอาออกแล้วใน E06-S07 (D-58)

**คำถามค้าง:**
- ✅ (เจ้าของตอบ 2026-10-03) สองเครื่องออฟไลน์: เครื่อง A ตั้งส่วนแบ่งย้อนไปก่อนการขายที่เครื่อง B เพิ่งปิด (Completed) — หลัง sync (a) ติดธงให้เจ้าของแก้วันที่ การขายนั้นใช้ส่วนแบ่งเดิมจนกว่าจะแก้ (ข้อเสนอ) · (b) ใช้ส่วนแบ่งใหม่ + ขอเหตุผล + ธงการจ่ายตาม D-16 → **ติดธง ให้เจ้าของแก้วันที่** — การขายที่ปิดแล้วคงส่วนแบ่งเดิมจนกว่าจะแก้
