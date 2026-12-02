# Story E03-S01: บุคคลและผู้ซื้อ เป็นข้อมูลหลักที่ sync

Status: Done (2026-12-02 · รีวิวอิสระ 2 รอบบน dev 27e3194 โดยผู้รีวิว 2 session_01LA7pk6wz3D6FDc6svEdFFN: รีวิวสตอรี่ (AC ครบ · ขาดเอกสาร DoD) และรีวิวโค้ด (ไม่มีข้อติด · N1 บันทึกเป็นข้อจำกัดใน Dev notes · N2–N4 แก้ในเอกสารนี้) — ที่มา: ลีด 13 ส่งต่อผลรีวิว · Test plan ติ๊กพร้อมเทสต์ · QA notes มีภาพและ offline/sync checklist) · เดิม: Review (ทีม spec 3 2026-12-02: AC ของ V1 ครบทุกข้อหลังปรับคำ 3 ข้อตามคำเจ้าของ `E03-q-s01-leftover-ac` (ยกไว้ใต้ AC) · ป้าย "ขัดกัน" ต่อแถวอยู่หลัง V1 · ยังไม่ Done เพราะขาดรีวิวอิสระระดับสตอรี่ (ดู Code review) · ลีดตรวจติ๊ก 2 ข้อที่ทีม spec ติ๊ก) · เดิม: Review (ทีม dev 11 2026-12-02: SYNC-4 มีเทสต์แล้ว · ยังไม่ Done เพราะ AC ที่ยังไม่ติ๊ก: (1) บทบาท "ผู้จ่าย" ในฟอร์ม v2 รอหัวหน้าทีมตัดสิน (2) `PeoplePicker` ไม่มีใน v2 รอตัดสินว่าใช้ `PayerPicker` แทนหรือเลิก AC (3) ทางเข้ารายชื่อคนงานจาก ☰ และการ์ดหน้าแรก ยังไม่ได้ไล่เทสต์ (4) วันที่ พ.ศ. ส่วน "แตะสลับ" ถูกแทนด้วยคำเจ้าของ `E03-q-era-switch` ส่วนแสดง พ.ศ. ยังไม่ได้ติ๊ก (5) ป้าย "ขัดกัน" ต่อแถว ไปหลัง V1) · เดิม: Review (ค) ต้องเขียนเทสต์เพิ่ม: เครื่องที่ 2 เห็นคนที่เครื่องแรกสร้างหลัง sync (SYNC-4) · ป้าย "ขัดกัน" ต่อแถวย้ายไปหลัง V1 (เจ้าของตอบ `answers/E03-q-master-conflict-badge` saved_at 2026-12-02T01:36:34.489Z คำต่อคำ: "ก · (แนะนำ) ไว้หลัง V1 · รุ่นแรกใช้แบบเดิม (ข้อมูลหลักแก้กันน้อย ไม่ใช่เรื่องเงิน)") · เดิม: Review (ค) ต้องเขียนโค้ดเพิ่ม: ป้าย "ขัดกัน" ต่อแถวในรายการข้อมูลหลัก (AC ป้าย sync) ยังไม่พบใน `src/v2/farm` บน dev f7b42ac; AC เครื่องที่ 2 เห็นคนหลัง sync ยังไม่มีเทสต์ 2 เครื่อง · เดิม: Review (เจ้าของตกลง AC 2026-10-03 · คัดแยก 2026-11-30: logic และหน้า v2 merge แล้วใน #79 (`src/core/master.ts`, `src/v2/farm/people-screens.tsx`, `buyers-screen.tsx`) และ #90 · ขาด: ตรวจ AC ทีละข้อกับ dev, ภาพหน้าจอ, รีวิวอิสระระดับสตอรี่)
Weight: 0.67

## Context

- Epic: `docs/epics/e03-master-data.md`
- PRD: MD-5, MD-6, SYNC-4, SYNC-10 · Decision log "ถูกแทนที่โดยไม่ต้องถาม" (ที่เก็บรายชื่อคนในเครื่อง → ข้อมูลหลักที่ sync) · D-27, D-55, D-65
- แทนที่: S16 — `src/store/people*.ts` (ที่เก็บในเครื่อง) → ข้อมูลหลักของกลุ่มฟาร์ม; คงกฎ stable id + ลบแบบกู้คืนได้ (Soft Delete, D-27) · เดิม: `PeoplePicker` ใช้ต่อ เปลี่ยนแหล่งข้อมูล (v2 ไม่มี `PeoplePicker` แล้ว ตัวเลือกคนคือ `PayerPicker` — ดู AC "ตัวเลือกคนทุกหน้า…" ที่ปรับคำตาม `E03-q-s01-leftover-ac`)
- ขึ้นกับ: E01-S02 (event id ทั่วโลก), E01-S09 (outbox sync), E01-S04 (Soft Delete), E01-S15 (ป้ายสถานะข้อมูล), E02-S02 (กลุ่มฟาร์ม)
- ใช้ต่อโดย: E03-S05 (จุดที่รับผิดชอบ), E03-S06 (ส่วนแบ่ง), E06-S03 (บัญชีหนี้คนงาน), E11-S02 (ผู้จ่าย), E13-S01 (การ์ด "ข้อมูลพนักงาน")
- UX: `docs/ux/flows/e03-master-data.md` (Q1–Q22 ตอบใน D-65)

## คำอธิบาย

ย้ายรายชื่อคนจากเครื่อง (S16) ไปเป็นข้อมูลหลักของกลุ่มฟาร์ม ที่ทุกเครื่องเห็นเหมือนกัน
เพิ่มบทบาทของคนและรายชื่อผู้ซื้อ เป็นรูปแบบแรกของ "ข้อมูลหลักเป็น event" ที่ story E03 อื่นใช้ต่อ
(คำบนจอ วันที่ และป้าย sync ต่อแถว ที่กำหนดในนี้ ใช้กับข้อมูลหลักทุก story ของ E03)

## Acceptance criteria

- [x] สร้าง / แก้ชื่อ / ลบ (กู้คืนได้) บุคคลได้ ทุกครั้งเป็น event ของกลุ่มฟาร์ม; แก้ชื่อแล้ว id ไม่เปลี่ยน (MD-5) — ✓ `src/core/master.ts` + `master.test.ts` "creates a person… rename keeps the id", "soft delete…restore" on dev f7b42ac; #79
- [x] บุคคลมีบทบาทได้มากกว่าหนึ่ง (เผื่อเลื่อนตำแหน่ง): คนกรีด · ผู้จัดการสวน · ผู้เช่า · **บทบาทอื่นพิมพ์เองได้** (เช่น "ลูกคนงาน"); **ต้องมีอย่างน้อย 1 บทบาท** · ไม่มีบทบาท "ผู้จ่าย" ในรายการ (ปรับคำ 2026-12-02 ตาม เจ้าของตอบ `answers/E03-q-s01-leftover-ac` saved_at 2026-12-02T14:24:41.115Z คำต่อคำ: "ก · (แนะนำ) ปรับ AC ตามแอปที่มี: ตัด "ผู้จ่าย" ออกจากรายการบทบาท · เปลี่ยน PeoplePicker เป็น "ตัวเลือกคนทุกหน้าอ่านรายชื่อชุดเดียว กรองตามบทบาทได้" · ย้ายป้ายขัดกันไปหลัง V1")
  เดิม: บุคคลมีบทบาทได้มากกว่าหนึ่ง (เผื่อเลื่อนตำแหน่ง): คนกรีด · ผู้จัดการสวน · ผู้จ่าย · ผู้เช่า · **บทบาทอื่นพิมพ์เองได้** (เช่น "ลูกคนงาน"); **ต้องมีอย่างน้อย 1 บทบาท** (เจ้าของตกลง AC 2026-10-03 — แทน D-65 ข้อ "คนไม่ต้องมีบทบาท")
  ✓ (ทีม spec 3 2026-12-02 ไล่เทสต์บน dev 4ba3d28 · ลีดตรวจ) vitest `src/core/master.test.ts` "holds several roles plus a typed-in one…" และ "needs a name and at least one role, built-in or typed" · jest `src/__tests__/v2-farm-people.test.tsx` "adds a person with built-in and typed roles…" และ "offers no ผู้จ่าย role, and keeps it on save for someone who already has it"
  เดิม: หมายเหตุ M1: หลายบทบาท + พิมพ์เอง + อย่างน้อย 1 บทบาท มีแล้ว (`validatePerson`, master.test) แต่ฟอร์ม v2 **ไม่ให้เลือกบทบาท "ผู้จ่าย"** (v2-farm-people.test "offers no ผู้จ่าย role") — ผู้จ่ายเลือกจากคนในฟอร์มค่าใช้จ่ายแทน → ข้อนี้ล้าสมัยบางส่วน รอหัวหน้าทีมตัดสิน — **ปิดแล้ว:** คำ AC ปรับตาม `E03-q-s01-leftover-ac` (#337)
- [x] คำบนจอของ Soft Delete = **"ลบ"** พร้อมบอกว่า **"กู้คืนได้"** (ไม่ใช้คำ "เก็บถาวร"); คนที่ลบแล้วไม่ขึ้นในตัวเลือก แต่บันทึกเก่าที่อ้างถึงยังแสดงชื่อได้ และกู้คืนได้ (D-65, D-27) — ✓ `personForm.delete` "ลบ (กู้คืนได้)" (`src/i18n/messages.ts`); `src/core/master.ts` + `master.test.ts` "soft delete hides…keeps the record resolvable"; v2-farm-people.test "deleted people…restore" on dev f7b42ac
- [x] ลบคนกรีด หรือเอาบทบาทคนกรีดออก ขณะยังรับผิดชอบจุดชั่ง (E03-S05) → **เตือน** พร้อมรายชื่อจุด **ไม่ขวาง**; จุดเหล่านั้นจะขึ้นคำเตือน "ยังไม่มีคนกรีด" (D-65) — ✓ v2-farm-people.test "warns, without blocking, when the tapper role goes" + "delete warns with the points"; `activeTapperOn` tests on dev f7b42ac
- [x] ผู้ซื้อ: เพิ่ม / แก้ / ลบ (กู้คืนได้); การขายใหม่ใช้ผู้ซื้อรายล่าสุดเป็นค่าเริ่มต้น (MD-6); **ผู้ซื้อล่าสุดถูกลบ → ไม่มีค่าเริ่มต้น ให้เลือกเอง** (D-65) — ✓ `defaultBuyer` + master.test "buyers (MD-6, D-65)"; v2-farm-people.test "คนรับซื้อยาง"; `src/v2/sale/start-screen.tsx` on dev f7b42ac
- [x] ตัวเลือกคนทุกหน้าอ่านรายชื่อชุดเดียว กรองตามบทบาทได้ (ปรับคำ 2026-12-02 ตาม เจ้าของตอบ `answers/E03-q-s01-leftover-ac` saved_at 2026-12-02T14:24:41.115Z คำต่อคำ: "ก · (แนะนำ) ปรับ AC ตามแอปที่มี: ตัด "ผู้จ่าย" ออกจากรายการบทบาท · เปลี่ยน PeoplePicker เป็น "ตัวเลือกคนทุกหน้าอ่านรายชื่อชุดเดียว กรองตามบทบาทได้" · ย้ายป้ายขัดกันไปหลัง V1")
  เดิม: `PeoplePicker` อ่านจากข้อมูลหลักชุดนี้ และกรองตามบทบาทได้
  ✓ (ทีม spec 3 2026-12-02 บน dev 4ba3d28 · ลีดตรวจ) รายชื่อชุดเดียว: `PayerPicker` (`src/v2/money/pieces.tsx:195`) อ่าน `peopleStore.list()` ซึ่งเป็น event ข้อมูลหลักของกลุ่ม (`src/store/people.ts:1-9`) ทุกหน้าเงินที่เลือกคนใช้ตัวนี้ (ค่าใช้จ่าย · คืนเงิน · หนี้ · เงินเดือน · ใบสั่ง) · เครื่องที่ 2 เห็นรายชื่อเดียวกัน: vitest `src/sync/master-sync.test.ts` (SYNC-4 ด้านล่าง) · กรองตามบทบาท: jest `src/__tests__/v2-salary-setup.test.tsx` "asks จ่ายให้ใคร with managers only…" (`onlyRoles={['manager']}` ไม่ขึ้นคนกรีดและเงินสวน) · ที่ไม่ได้ไล่ด้วยเทสต์: หน้าเลือกคนรับซื้อ (`PrepareBuyerScreen` `src/v2/prepare/prepare-screen.tsx:365-376` ใช้ `useMaster()` · หน้าเริ่มขาย `src/v2/sale/start-screen.tsx:134,167` ใช้ `peopleStore`/`filterPeople`) ไม่ผ่าน `PayerPicker` แต่อ่านข้อมูลหลักชุดเดียวกัน — ตรวจจากโค้ด
  เดิม: หมายเหตุ M1: v2 ไม่มี `PeoplePicker` แล้ว (ไม่พบใน `src` บน dev f7b42ac) ตัวเลือกคนแต่ละหน้าอ่าน `projectMaster` เอง → ข้อนี้ล้าสมัย
  เดิม: หมายเหตุชื่อ (2026-12-02): ตัวเลือกคนที่ใช้ร่วมกันใน v2 ชื่อ `PayerPicker` (`src/v2/money/pieces.tsx`) อ่าน `peopleStore.list()` และกรองตามบทบาท (`onlyRoles`/`workersOnly`) บน dev f2b25ce · ข้อกำหนดของ AC ไม่เปลี่ยน ยังไม่ติ๊ก (ยังไม่ได้ไล่เทสต์ทีละข้อ)
  — **ปิดแล้ว:** คำ AC ปรับตาม `E03-q-s01-leftover-ac` (#337) และติ๊กพร้อมเทสต์ข้างบน
- [x] รายชื่อคนงานเข้าได้จาก ☰ → "ข้อมูลฟาร์ม" และจากการ์ด "ข้อมูลพนักงาน" บนหน้าแรก (ตัวการ์ดอยู่ E13-S01); หน้าคนงานมีทางไป บัญชีหนี้ (E06-S03) · ส่วนแบ่ง (E03-S06) · จุดที่รับผิดชอบ (E03-S05) — ลิงก์ที่ story ปลายทางยังไม่ทำ ไม่ต้องแสดง (D-65) — ✓ (ทีม dev 11 2026-12-02 ไล่บน dev e73cab5) ทางเข้า: jest `v2-home.test.tsx` "picking an item closes the menu and opens the screen" (☰ `nav-farm` → `/v2/farm`) · `v2-farm-people.test.tsx` hub `hub-people` → `/v2/people` · `v2-home.test.tsx` การ์ด `mod-workers` → `/v2/people?filter=tapper` · ทางออกจากหน้าคนงาน: ส่วนแบ่ง `v2-farm-people.test.tsx` "shows roles, the points tapped now, the share…" (`/v2/share/<id>`) · บัญชีหนี้และจุดที่รับผิดชอบ: jest ใหม่ `src/__tests__/v2-farm-person-links-era.test.tsx` "opens the debt account and the point it taps" (`/v2/debt/<id>`, `/v2/point/<id>`; แดงเมื่อเปลี่ยนปลายทางลิงก์ ลองแล้วเอาออก)
- [x] วันที่บนจอแสดงเป็น พ.ศ. (เช่น `1 ต.ค. 2569`) แตะเพื่อสลับ พ.ศ./ค.ศ. ได้ (D-65) — ✓ อ่านตามคำเจ้าของ `E03-q-era-switch` (สลับที่ "เครื่องนี้" ที่เดียว ยกไว้ด้านล่าง): `master.test.ts` "formatThaiDate (D-65 Q1)" · ตั้งค่าเครื่อง `v2-farm-settings.test.tsx` "theme, hold time, speech, language and the date era" · บนหน้าข้อมูลหลัก jest ใหม่ `v2-farm-person-links-era.test.tsx` "shows the date a point was taken on in พ.ศ. by default" (`1 ต.ค. 2569`) และ "shows it in ค.ศ. when this device is set to ค.ศ." (`1 ต.ค. 2026`; แดงเมื่อ `useDay` ไม่สนค่าเครื่อง ลองแล้วเอาออก) (ทีม dev 11 2026-12-02)
  เดิม: หมายเหตุ M1: แสดง พ.ศ. แล้ว (`formatThaiDate`) แต่การสลับ พ.ศ./ค.ศ. ย้ายไปอยู่ที่ตั้งค่าเครื่อง (`v2f.era`, v2-farm-settings.test "เครื่องนี้") ไม่ใช่แตะที่วันที่ (`src/ui/date-text.tsx` บอกว่ายังไม่ทำ) → ข้อนี้ล้าสมัยบางส่วน — **ปิดแล้ว:** ตามคำเจ้าของ `E03-q-era-switch` (บรรทัดถัดไป)
  **superseded by owner answer `E03-q-era-switch`** (ส่วน "แตะเพื่อสลับ") — เจ้าของตอบ `answers/E03-q-era-switch` saved_at 2026-12-01T05:06:56.423Z คำต่อคำ: "ก · (แนะนำ) ที่ตั้งค่าเครื่องนี้ที่เดียว ตามแอปตอนนี้ — ไม่สลับผิดเพราะเผลอแตะ" (ข้อ AC นี้ไม่แก้คำ)
- [ ] **(หลัง V1)** ป้าย sync ต่อแถวในรายการข้อมูลหลัก แสดงเฉพาะ **"ขัดกัน"**; รอส่งดูที่ตัวบอกภาพรวม (E01-S10) (D-65) — ไม่อยู่ในขอบเขต V1 ไม่นับต่อการปิดสตอรี่นี้ (ปรับ 2026-12-02 ตาม เจ้าของตอบ `answers/E03-q-s01-leftover-ac` saved_at 2026-12-02T14:24:41.115Z คำต่อคำ: "ก · (แนะนำ) ปรับ AC ตามแอปที่มี: ตัด "ผู้จ่าย" ออกจากรายการบทบาท · เปลี่ยน PeoplePicker เป็น "ตัวเลือกคนทุกหน้าอ่านรายชื่อชุดเดียว กรองตามบทบาทได้" · ย้ายป้ายขัดกันไปหลัง V1")
  เดิม: ป้าย sync ต่อแถวในรายการข้อมูลหลัก แสดงเฉพาะ **"ขัดกัน"**; รอส่งดูที่ตัวบอกภาพรวม (E01-S10) (D-65)
  **ย้ายไปหลัง V1** — เจ้าของตอบ `answers/E03-q-master-conflict-badge` saved_at 2026-12-02T01:36:34.489Z คำต่อคำ: "ก · (แนะนำ) ไว้หลัง V1 · รุ่นแรกใช้แบบเดิม (ข้อมูลหลักแก้กันน้อย ไม่ใช่เรื่องเงิน)" (ข้อ AC นี้ไม่ลบ ทำหลัง 1.0)
- [x] เครื่องที่ 2 ในกลุ่มเดียวกันเห็นคนที่เครื่องแรกสร้าง หลัง sync (SYNC-4) — ✓ vitest `src/sync/master-sync.test.ts` "a person made offline on phone A shows on phone B after sync, same id and roles; rename and delete follow" (ทีม dev 11 2026-12-02): 2 เครื่องในกลุ่มเดียวกัน ผ่าน `SyncEngine` จริงกับเซิร์ฟเวอร์ปลอมที่แปลงผ่าน Firestore envelope · เครื่อง A สร้างคน (2 บทบาท) กับผู้ซื้อตอนออฟไลน์ → ยังไม่ถึง B → A ออนไลน์ sync → B sync เห็นคนเดิม id เดิม บทบาทเดิม และผู้ซื้อ · outbox ของ B ว่าง · A แก้ชื่อและลบผู้ซื้อ → B เห็นตาม · แดงเมื่อให้ engine ไม่เก็บ event ข้อมูลหลักที่ดึงมา (ลองแล้วเอาออก) · ไม่ใช้ emulator ไม่แตะ playwright config
- [x] รายชื่อคนมีตัวกรอง: ทุกคน · คนกรีด · ผู้จัดการ · ผู้ซื้อ · เจ้าของ; เลือกคนกรีด → แสดงเฉพาะคนกรีด (F12) (D-74) — ✓ `filterPeople` + master.test; v2-farm-people.test "filters by role", "the buyers filter lists buyers" on dev f7b42ac
- [x] (เจ้าของสั่ง 2026-10-11) บทบาท **ผู้ช่วยสวน** — ไม่ใช่เจ้าของ แต่ใช้แอปได้เหมือนเจ้าของ (บทบาทคนเป็นป้ายในข้อมูลหลัก ไม่มีสิทธิ์แยกตามบทบาท จึงไม่ต้องเปลี่ยนการเข้าถึง); เพิ่มคนจากตัวกรองบทบาทใด → ฟอร์มเริ่มที่บทบาทนั้น; รายชื่อเรียง เจ้าของสวน · ผู้จัดการ · ผู้ช่วยสวน · คนกรีดยาง · อื่นๆ — ✓ `sortPeopleByRole`, BUILTIN_ROLES `assistant`; v2-farm-people.test "starts a new person on the role of the filter", "groups the list owner, manager, assistant…" on dev f7b42ac; #90
- [x] สิ่งที่ลบแล้ว: ป้าย **"ลบแล้ว"** ใหญ่ชัด; ปุ่มกู้คืนเล็กลงเป็นปุ่มลิงก์ (F13) (D-74) — ✓ v2-farm-people.test "deleted people sit behind a small link, labelled ลบแล้ว, and restore from there" on dev f7b42ac
- [x] ตอนพิมพ์ชื่อคนใหม่ ให้แตะเลือกด้วยว่าเป็นใคร (เจ้าของสวน ผู้จัดการ คนงาน …) — แตะเพิ่ม 1 ครั้ง (เจ้าของตอบ `E03-q-payer-people-list-2` = ข 2026-12-01) — ✓ ทีม dev 8 2026-12-01 (`feature/e03-s01-new-name-role`): "+ คนอื่น" ใน `PayerPicker` (`src/v2/money/pieces.tsx`, ใช้ทุกหน้าที่เลือกผู้จ่าย) ถาม "เป็นใคร" ใต้ชื่อ เป็นกระเบื้อง 2 คอลัมน์ บทบาทชุดเดียวกับหน้าเพิ่มคน (ไม่มี ผู้จ่าย — ทีมเลือก) เลือก 1 อย่าง · บันทึกกดไม่ได้จนกว่าจะเลือก · ตัวเลือกที่รู้บทบาทอยู่แล้ว (เงินช่วยคนงาน → คนงาน) ไม่ถาม · ไม่เปลี่ยน schema (`roles` มีอยู่แล้วใน event คน) · mockup `docs/ux/mockups/e03-s01-new-name-role.html` pN1–pN3 · ภาพ `docs/ux/screenshots/v2/e03-s01-new-name-role/` · jest `src/v2/money/payer-picker.test.tsx`

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E03-q-era-switch` 2026-12-01T05:06:56.423Z: "ก · (แนะนำ) ที่ตั้งค่าเครื่องนี้ที่เดียว ตามแอปตอนนี้ — ไม่สลับผิดเพราะเผลอแตะ"
  → สลับ พ.ศ./ค.ศ. ที่หน้า "เครื่องนี้" ที่เดียว (ตามแอปตอนนี้) — AC "วันที่บนจอแสดงเป็น พ.ศ. ... แตะเพื่อสลับ" อ่านว่า: แสดง พ.ศ. ตามค่าเครื่อง ไม่มีการแตะสลับบนวันที่
- `E03-q-payer-people-list` 2026-12-01T05:06:05.424Z: "ไม่เข้าใจ จะทำในจอไหนอีก ถ้าหน้าจอมาให้ดูเพิ่มหน่อย"
  → ยังไม่ตัดสิน: เจ้าของขอดูหน้าจอที่เกี่ยวข้อง — ทีมส่งคำถามใหม่พร้อมภาพจริงบนแดชบอร์ด (ไม่เปลี่ยน AC จนกว่าจะได้คำตอบ)
- `E03-q-payer-people-list-2` 2026-12-01T13:33:08.862Z: "ข · ตอนพิมพ์ชื่อ ให้แตะเลือกด้วยว่าเป็นใคร (เจ้าของสวน ผู้จัดการ คนงาน …) — แตะเพิ่ม 1 ครั้ง"
  → AC ใหม่ (ท้ายรายการ AC) · ใช้กับการพิมพ์ชื่อคนใหม่ใน "ใครจ่ายไปก่อน" ด้วย (E11-S02)

## คำตอบเจ้าของ 2026-12-02 (แดชบอร์ด `answers/…`)

- `E03-q-s01-leftover-ac` 2026-12-02T14:24:41.115Z: "ก · (แนะนำ) ปรับ AC ตามแอปที่มี: ตัด "ผู้จ่าย" ออกจากรายการบทบาท · เปลี่ยน PeoplePicker เป็น "ตัวเลือกคนทุกหน้าอ่านรายชื่อชุดเดียว กรองตามบทบาทได้" · ย้ายป้ายขัดกันไปหลัง V1"
  → ปรับคำ AC 3 ข้อข้างบน (คำเดิมอยู่หลัง "เดิม:") · AC ของ V1 ครบ · ที่เหลือก่อน Done: รีวิวอิสระระดับสตอรี่

## Offline / sync

- สร้าง/แก้/ลบได้ออฟไลน์ ใช้ได้ทันที สถานะ Pending Sync; sync อัตโนมัติเมื่อมีเน็ต (SYNC-1/2)
- แก้คนเดียวกันซ้อนจากสองเครื่อง: **V1** = แก้คนละฟิลด์ รวมกัน · แก้ฟิลด์เดียวกัน อันที่มาทีหลังตามลำดับ fold ชนะ (`src/core/master.ts` หัวไฟล์; master.test "an edit replaces only the fields it names", "result does not depend on the order rows arrived in") · ป้าย "ขัดกัน" ต่อแถวทำหลัง V1 (คำเจ้าของ `E03-q-master-conflict-badge` ยกไว้ที่ AC ป้าย sync: "รุ่นแรกใช้แบบเดิม") · ข้อมูลหลักไม่ใช่เรื่องเงิน
  เดิม: แก้คนเดียวกันซ้อนจากสองเครื่อง → ใช้กลไก Conflict ของ E01 ไม่ทับเงียบ ๆ (รวมอัตโนมัติเมื่อแก้คนละฟิลด์ที่ไม่ใช่เงิน — D-30)
- ข้อมูลหลักแยกตามกลุ่มฟาร์ม (rules ฝั่งเซิร์ฟเวอร์, NFR-5)

## Test plan

- [x] Vitest (core): projection ของ event บุคคล/ผู้ซื้อ — สร้าง แก้ชื่อ ลบ/กู้คืน บทบาท (รวมไม่มีบทบาท) ผู้ซื้อล่าสุด, ผู้ซื้อล่าสุดถูกลบ → ไม่มีค่าเริ่มต้น — ✓ `src/core/master.test.ts` "creates a person with roles, and a rename keeps the id", "soft delete hides…; restore brings it back", "holds several roles plus a typed-in one…", "needs a name and at least one role…", "adds and renames a buyer", "the latest buyer is the default…", "latest buyer deleted → no default…" · "รวมไม่มีบทบาท" ล้าสมัย: AC 2026-10-03 ต้องมีอย่างน้อย 1 บทบาท (เทสต์ "needs a name and at least one role")
- [x] Vitest (core): ลบคนกรีดที่ยังมีจุด → ได้คำเตือนพร้อมรายชื่อจุด แต่ลบสำเร็จ — ✓ master.test "a person's points on a day, for the people screen and the delete warning", "is none once the tapper role is removed" · การลบสำเร็จพร้อมคำเตือนอยู่ที่ jest `v2-farm-people.test.tsx` "shows roles, the points tapped now, the share; delete warns with the points and soft-deletes", "warns, without blocking, when the tapper role goes…"
- [x] jest-expo: `PeoplePicker` กรองตามบทบาท, สร้างแล้วเลือกในขั้นเดียว (คงจาก S16); คำบนจอ "ลบ" + "กู้คืนได้"; วันที่ พ.ศ. แตะสลับ ค.ศ. — ✓ กรองตามบทบาท: `v2-farm-people.test.tsx` "…filters by role", `v2-salary-setup.test.tsx` "asks จ่ายให้ใคร with managers only…" · สร้างแล้วเลือกในขั้นเดียว: `src/v2/money/payer-picker.test.tsx` ("+ คนอื่น") · ลบ/กู้คืน: `v2-farm-people.test.tsx` "deleted people sit behind a small link, labelled ลบแล้ว, and restore from there" · พ.ศ./ค.ศ.: `v2-farm-person-links-era.test.tsx` 2 ข้อ, `v2-farm-settings.test.tsx` · ชื่อ `PeoplePicker` และ "แตะสลับ" ล้าสมัย: ตาม `E03-q-s01-leftover-ac` (ตัวเลือกคนคือ `PayerPicker`) และ `E03-q-era-switch` (สลับที่ "เครื่องนี้" ที่เดียว)
- [x] Playwright: สร้างคนตอนออฟไลน์ → reload → ยังอยู่ + ตัวบอกรอส่ง (ไม่มีป้ายต่อแถว) — ✓ `e2e/v2-farm.spec.ts` "/ → splash → home → farm settings: add and edit everything offline, still there after a reload" (ออฟไลน์ เพิ่มคน แก้ชื่อ reload แล้วยังอยู่ · `sync-pill` บนหัวแอป)

## Verification

- [x] (AC ชื่อใหม่ + เป็นใคร, 2026-12-01 ทีม dev 8) jest `payer-picker.test.tsx` 3/3 (2 ข้อแดงบนโค้ดเดิม) · jest ทั้งชุด 1402/1402 · vitest 1764/1764 · tsc / eslint สะอาด ·
  `npx expo export --platform web` + Playwright phone-portrait (Chromium ของเครื่อง): `e2e/v2-money.spec.ts` 38 ผ่าน (รวม CT-13 กระเบื้องพอดี 320/360/390 × S/M/L) + script ถ่ายภาพก่อน/หลัง ·
  ภาพเทียบ mockup ↔ build: pN1 ↔ `after-typed.png`, pN2 ↔ `after-role.png`, pN3 ↔ `after-saved.png` (build มีการ์ด "สวนต้องคืน" ใต้กระเบื้อง ซึ่งมีอยู่แล้วเดิม)
  · เทสต์เดิมที่กด "+ คนอื่น" (jest v2-expenses 2 ข้อ, e2e v2-money 2 จุด) เพิ่มการแตะบทบาท 1 ครั้งก่อนบันทึก — ไม่ได้ตัดการตรวจใด
## Dev notes

- 2026-12-02 (รีวิวโค้ด N1, ผู้รีวิว 2): ข้อจำกัดที่รู้แล้ว — `MasterStore.addBuyer` / `renameBuyer` (`src/store/master-store.ts`) ไม่ตรวจชื่อว่างและไม่ข้ามการเปลี่ยนชื่อที่ไม่เปลี่ยนอะไร ที่ระดับ store · หน้าจอกันชื่อว่างไว้แล้ว (`src/v2/farm/buyers-screen.tsx` ไม่บันทึกและขึ้น "ต้องใส่ชื่อ") · ตัวกันที่ store ตามมาใน PR เล็ก

## Code review

- 2026-12-02: รีวิวอิสระ 2 รอบโดยผู้รีวิว 2 (session_01LA7pk6wz3D6FDc6svEdFFN) บน dev 27e3194 — รีวิวสตอรี่ (AC ครบ · ขาดเอกสาร DoD) และรีวิวโค้ด (ไม่มีข้อติด · N1 เป็นข้อจำกัดใน Dev notes) · บันทึกบน GitHub: https://github.com/goonjs/mon-farm/pull/345#pullrequestreview-6158197645
- เดิม: ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`), #82 (`c48871d`), #90 (`0b2d482`) และ #54/#55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)
- เดิม: `src/core/master.test.ts` มี describe "review fixes (independent review 2026-10-09)" แต่ไม่มีลิงก์ ไม่มี session ผู้รีวิว และไม่มี commit ที่รีวิว → ไม่นับเป็นรีวิวของสตอรี่นี้

## QA notes

- ภาพหน้าจอ: `docs/ux/screenshots/e03-s11/people-390-m.png`, `person-390-m.png`, `buyers-390-m.png` และ `-360-l` · `docs/ux/screenshots/ui-v2/farm/` (03-people … 07-buyer-form) · `docs/ux/screenshots/v2/e03-s01-new-name-role/`
- แยกตามกลุ่มฟาร์ม (NFR-5): `firestore/rules.test.ts` "not a member (ACC-5, NFR-5)" — อ่าน/เขียนกลุ่มอื่นไม่ได้ · "rejects an event whose groupId is another group"
- Offline / sync checklist (`docs/checklists/offline-sync-checklist.md`):
  - [x] ใช้ได้ไม่มีเน็ต — e2e `v2-farm.spec.ts` "add and edit everything offline, still there after a reload"
  - [x] เขียนตอนออฟไลน์เก็บไว้ครบ — e2e เดียวกัน (reload แล้วยังอยู่) · vitest `src/sync/master-sync.test.ts` (outbox ของเครื่อง A ก่อน sync)
  - [x] sync เมื่อเน็ตกลับ — `master-sync.test.ts` 2 เครื่อง · e2e `sync-emulator.spec.ts` "sends the new group, then what was recorded offline once the network returns" · `sync-restore.spec.ts` เครื่องที่ 2 เห็นข้อมูลกลุ่ม
  - [x] sync ล้มหรือขัดกันมีทางลองใหม่ — sync ล้ม: vitest `src/sync/engine.test.ts` "refused for real (not a member): error with retry, outbox kept, no automatic retry" และ "does not keep re-sending the rejected event on every run; retry() tries it again" (กลไก E01 ใช้กับทุก event รวมข้อมูลหลัก) · ขัดกัน: ไม่มีใน V1 — ป้าย "ขัดกัน" ต่อแถวหลัง V1 ตามคำเจ้าของ (ไม่ครอบคลุม)
  - [x] ข้อมูลขัดกันแก้ตามกลยุทธ์ — V1 ตามหัวข้อ Offline / sync (คนละฟิลด์รวมกัน · ฟิลด์เดียวกันอันหลังตามลำดับ fold ชนะ) · ข้อมูลหลักไม่ใช่เงิน (`docs/architecture.md` กฎ "ไม่มี LWW กับเงิน" ไม่ถูกแตะ)
  - [x] sync ไม่ครบยังลองใหม่ได้ — log ต่อท้ายอย่างเดียว ส่งซ้ำได้ (`firestore/rules.test.ts` "cannot re-create an event id that already exists")
  - [x] เห็นสถานะ sync — `sync-pill` บนหัวแอป (e2e v2-farm)
  - [x] ไม่พบการหายของข้อมูล — `master-sync.test.ts` แก้ชื่อและลบตามไปอีกเครื่อง

## คำถามเจ้าของ

- ข้อมูลในเครื่องจากเวอร์ชันเดิม (คนของ S16, farm profile ของ S27, การขายที่บันทึกไว้): (a) ย้ายเข้าข้อมูลหลัก · (b) เริ่มใหม่ ทิ้งของเดิม · (c) ย้ายเฉพาะคน/โครงสร้าง ไม่ย้ายการขายเก่า

**คำตอบเจ้าของ (2026-10-03):**
- ข้อมูลเก่าในเครื่อง → **เริ่มใหม่ ทิ้งของเดิม** (ไม่ย้าย S16/S27/การขายเก่า)

**คำตอบเจ้าของ (2026-10-03) — UX e03 Q1–Q6, Q20 (D-65):**
- Q1 วันที่ → **พ.ศ.** แตะสลับ พ.ศ./ค.ศ.
- Q2 ที่อยู่ข้อมูลหลัก → เมนู ☰ → **"ข้อมูลฟาร์ม"**; การ์ด "ข้อมูลพนักงาน" บนหน้าแรก → รายชื่อคนงาน → บัญชีหนี้/ส่วนแบ่ง/จุดที่รับผิดชอบ
- Q3 คำบนจอ → **"ลบ" + "กู้คืนได้"**
- Q4 คนต้องมีบทบาทไหม → **ไม่ต้อง** — **superseded:** เจ้าของตกลง AC 2026-10-03 ต้องมีอย่างน้อย 1 บทบาท (ท้ายหัวข้อนี้, D-68)
- Q5 ลบคนกรีดที่ยังมีจุด → **เตือน ไม่ขวาง**
- Q6 ผู้ซื้อล่าสุดถูกลบ → **ไม่มีค่าเริ่มต้น**
- Q20 ป้าย sync ต่อแถว → **แสดงเฉพาะ "ขัดกัน"**

**คำถามค้าง:**
- ✅ (เจ้าของตอบ 2026-10-03) Q21 คำไทยของ "Conflict" ทั้งแอป (ร่วมกับ E01-S10/S11): D-65 ใช้ป้าย "ขัดกัน" กับแถวข้อมูลหลัก — ถือว่าใช้คำ **"ขัดกัน"** ทุกที่ในแอปเลยไหม → ใช้คำ "ขัดกัน" ทั้งแอป (ตามคำตอบ mockup ข้อ 15)

**เจ้าของตกลง AC (2026-10-03):** แก้ข้อบทบาท — มีหลายบทบาทได้ ต้องมีอย่างน้อย 1 บทบาท บทบาทอื่นพิมพ์เองได้ (D-68)
