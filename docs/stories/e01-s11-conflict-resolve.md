# Story E01-S11: ตรวจจับ Conflict + หน้าจอให้เจ้าของเลือก

Status: In Progress (คัดแยก 2026-11-30: มีแค่ core `src/core/conflicts.ts` (#58) · ยังไม่มีหน้าเลือก และ `baseEventId` ยังไม่ต่อ)
Weight: 0.63

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- PRD: SYNC-4, SYNC-9, NFR-3
- Architecture: "2026-10-02 — Direction" แถว *Sync unit* (`targetId` + `baseEventId`); E01-S01
- ขึ้นกับ: E01-S09, E01-S10

## คำอธิบาย

การแก้คือ event ใหม่ที่อ้าง `targetId` + `baseEventId`; สองการแก้บน base เดียวกันจากต่างเครื่องที่รวมอัตโนมัติไม่ได้ตาม D-30 = Conflict
ห้ามเลือกค่าเองแบบเงียบ ๆ ให้เจ้าของตัดสิน
(การนับซ้ำ/ส่งต่อการขาย SYNC-5…7 อยู่ E04)

## Acceptance criteria

- [ ] การแก้ทุกครั้งบันทึก `targetId` + `baseEventId` (SYNC-9)
- [ ] สองการแก้บน base เดียวกัน: คนละฟิลด์ที่ไม่ใช่เงิน/น้ำหนัก/จำนวน/สถานะ → รวมอัตโนมัติ; นอกนั้น → Conflict ทุกเครื่อง; ไม่มี last-write-wins (SYNC-4, D-30)
- [ ] การตัดสินใช้ `resolve` ที่มี `baseEventId` + `alsoBasedOn` ปิดทุก head (architecture §ตรวจ Conflict)
- [ ] ระหว่างยังไม่ตัดสิน แสดงค่าก่อนแก้ (ค่า base) พร้อมธง Conflict — ค่าที่ขัดกันไม่ถูกนำไปคิดเงินแบบเงียบ ๆ (NFR-3)
- [ ] ระหว่างยังไม่ตัดสิน คำนวณได้ (ใช้ค่า base) แต่ **ห้าม** ปิด/สรุปเงินการขาย และห้ามบันทึกการจ่ายเงิน จนกว่าจะตัดสิน — Conflict **ใดก็ได้** ในการขายนั้น รวมฟิลด์บรรยาย เช่น หมายเหตุ (เจ้าของ 2026-10-03) — ขึ้นข้อความไทยบอกเหตุ + พาไปหน้าจอตัดสิน (ปิดการขาย/สถานะการจ่ายอยู่ E05-S05)
- [ ] หน้าจอตัดสิน: แสดงทั้งสองค่า + ใคร/เครื่องไหน/เมื่อไร; มี 3 ตัวเลือก: ค่าจากเครื่อง A · ค่าจากเครื่อง B · คงค่าเดิม (ค่า base); เลือกแล้วบันทึกเป็น event ใหม่ (D-39)
- [ ] ไม่มีช่องพิมพ์ค่าอื่นเองบนหน้าจอตัดสินใน MVP (D-39)
- [ ] ตัดสินได้ออฟไลน์; sync แล้ว Conflict หายทุกเครื่อง
- [ ] ลบบนเครื่องหนึ่ง + แก้บนอีกเครื่อง → Conflict เช่นกัน (E01-S04)

### AC เพิ่ม (คำตอบเจ้าของ 2026-11-30)

เจ้าของตอบ `answers/E01-q-conflict-pick` saved_at 2026-11-30T23:18:37.482Z คำต่อคำ: "ก · (แนะนำ) เลือกตรงรายการนั้นเลย เพิ่ม "คงค่าเดิม" กับบอกว่าใคร/เครื่องไหน/เมื่อไร และแตะป้าย "ขัดกัน" แล้วพาไปรายการแรกที่ต้องเลือก"

เจ้าของตอบ `answers/E01-q-farm-data-two-phones` saved_at 2026-11-30T23:17:50.410Z คำต่อคำ: "ก · (แนะนำ) % ส่วนแบ่งและคนกรีดประจำจุดต้องขึ้น "ขัดกัน" ให้เลือก ส่วนชื่อคนหรือชื่อจุดเก็บค่าที่บันทึกทีหลังได้ เพราะกระทบเงิน"

- [ ] **CF-V1-1** เลือกค่าที่ถูกตรงรายการที่ขัดกันนั้นเลย (ไม่มีหน้ารวม) มี 3 ทาง: ค่าจากเครื่อง A · ค่าจากเครื่อง B · คงค่าเดิม — เทสต์: jest หน้ารายการค่าใช้จ่าย/ข้อมูลฟาร์มที่ขัดกันมี 3 ตัวเลือก + vitest `conflicts.ts` "คงค่าเดิม" คืนค่าก่อนแก้
- [ ] **CF-V1-2** แต่ละตัวเลือกบอก ใครแก้ · เครื่องไหน · เมื่อไร — เทสต์: jest แสดงชื่อผู้แก้ ชื่อเครื่อง เวลา จาก event
- [ ] **CF-V1-3** แตะป้าย "ขัดกัน" ที่หัวจอ → ไปรายการแรกที่ต้องเลือก — เทสต์: Playwright สองเครื่อง (emulator) สร้างข้อขัดกัน แตะป้าย ไปถึงรายการ พร้อมภาพจาก script
- [ ] **CF-V1-4** ข้อมูลฟาร์ม: % ส่วนแบ่งคนกรีด และคนกรีดประจำจุด ถ้าสองเครื่องแก้ไม่ตรงกัน → ขึ้น "ขัดกัน" ให้เลือก (ไม่เก็บค่าหลังเงียบ ๆ) — เทสต์: vitest `master.ts` สองเครื่องแก้ share/assignment พร้อมกัน → มี conflict
- [ ] **CF-V1-5** ข้อมูลฟาร์มอื่น (ชื่อคน ชื่อจุด) เก็บค่าที่บันทึกทีหลังเหมือนเดิม — เทสต์: vitest ชื่อแก้สองเครื่อง → ค่าหลังชนะ ไม่มี conflict

## Offline / sync behavior

- ตรวจจับตอนรวม event (หลัง pull) — ทำงานเหมือนกันทุกเครื่อง ไม่พึ่งเซิร์ฟเวอร์
- สองเครื่องตัดสินต่างกันขณะออฟไลน์ → เป็น Conflict ใหม่ ไม่ทับกัน

## Test plan

- [ ] Vitest: ฟังก์ชันตรวจ Conflict (base เดียวกัน / ต่อกัน / ลบ+แก้), projection ใช้ค่า base ไม่ใช้ค่าที่ขัดกัน; มี Conflict ค้าง → ปิดการขาย/จ่ายเงินถูกปฏิเสธ
- [ ] jest-expo: หน้าจอตัดสิน — แสดงสองค่า, เลือกแล้วเกิด event
- [ ] integration บน emulator: 2 client แก้ราคาเดียวกันออฟไลน์ → online → Conflict ทั้งคู่ → ตัดสิน → หาย

## คำถามเจ้าของ

- ระหว่าง Conflict ยังไม่ตัดสิน แสดงค่าไหน และยอมให้คิดเงิน/ปิดการขายไหม

**คำตอบเจ้าของ (2026-10-03):**
- แสดงค่าก่อนแก้ (ค่า base) พร้อมธง Conflict
- คำนวณได้ แต่ปิด/สรุปเงินการขาย หรือจ่ายเงิน ทำไม่ได้จนกว่าจะตัดสิน

**คำตอบเจ้าของ (2026-10-03) — จาก mockup `docs/ux/mockups/flow-v1.html`:**
- ?16 ตัวเลือกตัดสิน Conflict ใน MVP → **3 ตัวเลือก: ค่าจากเครื่อง A · ค่าจากเครื่อง B · คงค่าเดิม** (D-39)
- **เฟสถัดไปหลัง MVP:** ปรับเป็นค่าอื่นเองบนหน้าจอตัดสิน — ไม่อยู่ใน story นี้

## Verification

## Dev notes

### 2026-10-09 (overnight, team INFRA) — core เท่านั้น

- `src/core/conflicts.ts`: `foldRecord` (กราฟ `baseEventId`/`alsoBasedOn`, head, ค่า base ของ ancestor ร่วม, กฎ D-30
  ต่อฟิลด์, ลบ vs แก้, change ที่มาก่อน base = รอ), `resolution` (based on ทุก head), `blockingConflicts`
- ยังไม่ทำ: AC1 (event การแก้ทุกตัวยังไม่มี `baseEventId` — ต้องแก้ envelope/projection), ต่อเข้า projection,
  หน้าจอตัดสิน 3 ตัวเลือก (D-39), integration บน emulator; registry ฟิลด์ strict ใน `STRICT_FIELDS` เป็นชุดเริ่มต้นที่ต้องตรวจกับ
  payload จริงเมื่อ envelope มา

## Code review

- 2026-10-09 independent review (separate agent, read-only), fixed in e64fe1a: pull/fetch had no timeout (the engine
  could hang forever) → 30-second timeout; a corrupt doc's error vanished on the next run → its id is kept until `retry()`
  re-checks it (`integrityIds()`); unhandled rejections from timers; one refused event held back the whole outbox;
  `stop()` didn't stop retries; the cursor could move backwards; conflict options nested in two lines were lost.
  Not fixed (minor): `unauthenticated` retries forever with no token refresh (needs login E02-S01); the first full
  download is not paged; `foldRecord` recurses once per event in the chain

## QA notes
