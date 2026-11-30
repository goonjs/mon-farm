# Story E01-S08: Firestore — event แก้ไม่ได้ + security rules แยกกลุ่มฟาร์ม

Status: Done (rules #35 `9969c27` CI เขียว · รีวิวอิสระ 2026-10-03 · rules released to `(default)` 2026-10-11, D-84 · คัดแยก 2026-11-30: 2 AC ที่เหลือ (push ซ้ำ idempotent) สร้างใน engine ของ E01-S09 — `src/sync/engine.ts` `checkEach`, `src/sync/firestore-remote.test.ts` "re-sending an id the server holds is refused…", `src/sync/engine.test.ts` เคส integrity)
Weight: 0.63

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- PRD: SYNC-4, ACC-4, ACC-5, NFR-5 · D-1
- Architecture: "2026-10-02 — Direction" แถว *Backend*, *Sync unit*; E01-S01
- ขึ้นกับ: E01-S01, E01-S02, E01-S07
- ปรับตาม D-34 (2026-10-03)

## คำอธิบาย

วาง `groups/{gid}/events/{eventId}` เป็นเอกสาร **สร้างอย่างเดียว** และ rules ที่ให้เฉพาะสมาชิกกลุ่ม
(`groups/{gid}/members/{uid}`, มี `role`) อ่าน/เขียนได้ — ฝั่งเซิร์ฟเวอร์ ไม่ใช่แค่ UI

## Acceptance criteria

- [x] สมาชิกที่ login แล้วสร้าง event ในกลุ่มตัวเองได้; update/delete event ถูกปฏิเสธเสมอ (SYNC-4)
- [x] ผู้ที่ไม่ใช่สมาชิก หรือไม่ login อ่าน/เขียนกลุ่มนั้นไม่ได้ (ACC-5, NFR-5)
- [x] rule ตรวจ `actor.userId == request.auth.uid` และ document id ตรงกับ `id` ใน event
- [x] client ถือว่า "มีเอกสารนี้อยู่แล้ว **และ canonical JSON เท่ากัน**" = ส่งสำเร็จ (push ซ้ำ idempotent); มีอยู่แต่เนื้อหาต่าง = error ด้านความถูกต้อง ห้ามทับ (architecture §Sync engine)
- [x] batch 500 event ที่ทุกตัวเรียก `isMember` ไม่ชนเพดาน 20 access call ของ rules (test บน emulator)
- [x] rules + index อยู่ใน repo, deploy เข้า database `(default)` ซึ่งใช้เป็น dev ไปก่อน (D-84; ไม่มี database `dev`); prod จริงแยกทีหลัง

## Offline / sync behavior

- ยังไม่มี sync engine (อยู่ E01-S09); story นี้วางฝั่งเซิร์ฟเวอร์ที่ทนการส่งซ้ำและส่งไม่เป็นลำดับ

## Test plan

- [x] rules unit test บน Firestore emulator: สมาชิก / ไม่ใช่สมาชิก / ไม่ login × create / read / update / delete
- [x] test create ซ้ำ id เดิม → ปฏิเสธ และ client adapter แปลเป็นสำเร็จ

## ต้องให้เจ้าของทำ/อนุมัติ

- อนุมัติติดตั้ง `firebase` (JS SDK) และ `@firebase/rules-unit-testing` (gate dependency + ผลตรวจ, ทำ `npm audit` baseline ใหม่)
- emulator ต้องใช้ Java ที่อยู่นอก repo → ขออนุญาต
- อนุมัติ deploy rules เข้า prod (database `(default)`) — เจ้าของอนุมัติ deploy เข้า `(default)` แล้ว 2026-10-11 (D-84); prod จริงแยกทีหลัง
- D4 (ตัดสินแล้ว 2026-10-03): **คง `overrides` grpc-js ^1.14.5 / basic-ftp ^6.2.1 ไว้จนกว่า upstream จะแก้** — ณ 2026-10-03 ยังไม่พบ override นี้ใน `package.json` บน `dev`; เมื่อเพิ่มพร้อม dependency ของ story นี้ ให้คงไว้และตรวจทุกครั้งที่อัปเดต upstream ว่าเอาออกได้หรือยัง

## Verification

## Dev notes

### DoD ของ story นี้

- [x] test บน emulator (`firestore/rules.test.ts`) เขียนก่อน เห็นแดงก่อนเขียว (rules ปิดทั้งหมด → 3 test ล้มเหลว: สร้าง, อ่าน, batch 500) แล้วเขียว 16/16; หลัง review เพิ่มเป็น 57 test (แดง 16 ข้อก่อนเติม type check ใน rules แล้วเขียว 57/57)
- [x] `firestore.rules` + `firestore.indexes.json` + `firebase.json` ใน repo; `npm run test:rules` ผ่าน
- [x] พิสูจน์ว่า test จับ rules ที่หย่อนได้ (mutation check): ถอดทีละ clause ของ envelope (id, groupId, actor, receivedAt, schema และ type check ทั้ง 11 ข้อ) และของ rules กลุ่ม/สมาชิก/collection-group/users/invites — ทุกกรณีมี test ล้มเหลวตรงจุด ยกเว้น 1 ข้อที่ซ้ำซ้อนโดยออกแบบ (ดู Code review)
- [x] บันทึก `npm audit` ก่อน/หลัง (ด้านล่าง)
- [x] typecheck + test:core ผ่าน; CI มีขั้น `test:rules` (JDK 21 + cache emulator) — รอ CI จริงของ PR
- [x] reviewer อิสระ (agent แยก session) ตรวจแล้ว — ดู Code review; แก้ข้อ major ทั้งสองแล้ว
- [x] deploy rules เข้า database `(default)` (ใช้เป็น dev ตาม D-84, 2026-10-11) — ไม่มี database `dev` จนกว่าจะอัปเกรดแผน
- [x] client adapter แปลง "มีอยู่แล้วและ canonical JSON เท่ากัน" เป็นสำเร็จ (AC ข้อ 4) — ทำใน `SyncEngine` (E01-S09) กับ fake ที่จำลอง rules; adapter Firestore จริงรอ E02/D-48

### สถานะ 2026-10-09 (overnight, team INFRA)

- AC4 ฝั่ง client: ทำใน `SyncEngine` (E01-S09, branch `feature/e01-sync`) — batch ถูกปฏิเสธ (`permission-denied`) → ส่งทีละตัว →
  `fetch` เทียบ canonical JSON: เท่ากัน = สำเร็จ (ack หาย), ต่าง = error ความถูกต้อง ไม่ทับ, ไม่มี = ถูกปฏิเสธจริง; test
  "an ack lost in transit…" / "the server holding different content…" กับ `FakeRemote` ที่จำลอง rules create-only
  (เขียน id ที่มีแล้ว = `permission-denied`) — adapter Firestore จริงยังรอ envelope + E02 + database `dev` (ดู E01-S09)
- `npm run test:rules` บน emulator ใน sandbox: 57/57 ผ่าน (2026-10-09) — ไม่ได้ deploy rules และไม่ได้แตะโปรเจกต์ cloud
- D4: `overrides` grpc-js ^1.14.5 / basic-ftp ^6.2.1 **มีอยู่แล้ว** ใน `package.json` บน `dev` — หมายเหตุ "ยังไม่พบ" ข้างบนล้าสมัย
- ~~เหลือ: deploy rules เข้า database `dev` (D-48) และอนุมัติ deploy prod~~ — ปิดแล้วตาม D-84 (deploy เข้า `(default)` 2026-10-11)

### สถานะ 2026-10-03

- (แทนที่โดย D-84 ชั่วคราว: dev/preview ใช้ `(default)`) โปรเจกต์เดียว (D-34): prod = database `(default)`, dev/preview = database `dev`; `firebase.json` deploy rules + indexes ชุดเดียวกันเข้าทั้งสอง database
  ⚠️ rules แยกไม่ได้ว่าคำขอมาจาก build prod หรือ preview — การแยก database กันความผิดพลาด ไม่ใช่ขอบเขตความปลอดภัย (ADR 0001 amendment 2)
- ติดตั้ง `firebase@12.19.0` (dependencies), `@firebase/rules-unit-testing@5.0.2` และ `firebase-tools@15.32.1` (dev) ด้วย `--ignore-scripts` ตามที่เจ้าของอนุมัติ; ผู้เผยแพร่เป็นบัญชี Google/Firebase (firebase-ops, google-wombot)
- `overrides` `@grpc/grpc-js ^1.14.5`, `basic-ftp ^6.2.1` คงไว้ตาม D4 — ⚠️ grpc-js ^1.14.5 อยู่นอกช่วงที่ `firebase` ประกาศ (ใช้เป็น Node transport ของ emulator test; test ผ่านแล้ว) ให้เจ้าของตรวจ และตรวจซ้ำทุกครั้งที่อัปเดต upstream
- เพิ่ม 593 package, ลบ 0, **ไม่มีเวอร์ชันของ package เดิมเปลี่ยน**; 3 ตัวมี install script (`@firebase/util`, `protobufjs`, `re2`) ไม่ได้รันเพราะ `--ignore-scripts`
- `npm audit`: ก่อน 67 (54 high) → หลัง 73 (56 high) = **ใหม่ 6 รายการ (high 2: `firebase-tools` ผ่าน `chokidar`, `re2`)** ทั้งหมดเป็นเครื่องมือ dev (CLI/emulator) ไม่อยู่ใน bundle ที่ ship; ตัวเลข 22→27 ที่ session ก่อนบันทึกไว้ทำซ้ำไม่ได้ ณ วันนี้ (advisory/lockfile ของ `dev` เปลี่ยน)
- ข้อผิดพลาดใน test ร่างเดิมที่แก้: test batch 500 สร้าง `writeBatch` กับ ref จาก Firestore instance คนละตัว → ใช้ instance เดียว
- emulator JAR เก็บที่ `~/.cache/firebase/emulators` (เจ้าของอนุญาตเฉพาะ path นี้)

## Code review

**Reviewer อิสระ (agent แยก, read-only), 2026-10-03:** verdict เดิม *merge after fixes*; แกนควบคุมการเข้าถึงถูกต้อง
ไม่พบช่องอ่าน/เขียนข้ามกลุ่ม (ลองยิงบน emulator: non-member, ออกจากกลุ่มแล้ว, ยึด gid เดิม, เข้ากลุ่มเอง, ยก role, collection-group query)

| # | ระดับ | ข้อสังเกต | ผล |
|---|---|---|---|
| 1 | major | `validEvent` ไม่ตรวจชนิดข้อมูล (deviceSeq/ts/payload/source/kind/actor.deviceId ฯลฯ) — สมาชิกยัดค่าเพี้ยนได้ | **แก้แล้ว** เพิ่ม type check ตาม architecture §Event envelope + test ข้อละ 1 ข้อ (16 test) ผ่าน mutation check |
| 2 | major | rules `groups`/`members`/collection-group/`users`/`invites` ไม่มี test | **แก้แล้ว** เพิ่ม test ครบตามรายการ review (สร้าง/เข้า/ยกสิทธิ์/ออก/เตะ/อ่านข้ามกลุ่ม) + 2 test ที่ mutation check ชี้ว่ายังขาด (role แรกต้อง owner; ผู้สร้างเพิ่มตัวเองกลับหลังออกไม่ได้) |
| 3 | minor | story ติ๊ก "ผู้ที่ไม่ใช่สมาชิกอ่าน/เขียนกลุ่มไม่ได้" ทั้งที่ยังไม่มี test กลุ่ม | แก้โดยข้อ 2 |
| 4 | minor | group/member create ไม่มี `hasOnly` / ตรวจชนิด | **ยังไม่ทำ — ส่งให้ E02**: ฟิลด์จริงของ group/member ยังไม่นิ่ง การล็อกตอนนี้เสี่ยงทำ E02 ต้องแก้ rules; E02 ต้องเพิ่ม `hasOnly` พร้อม test |
| 5 | minor | owner ออกจากกลุ่มได้ (กลุ่มไม่มี owner); สมาชิกคนสุดท้ายออกไม่ได้ (D-26) | **คำถามเจ้าของ (E02):** ต้องห้าม owner ออกไหม — ตอนนี้ rules อนุญาต |
| 6 | minor | `signedIn()` = `auth != null` รับ anonymous provider ได้ ทั้งที่ระบุ Google login | **คำถามเจ้าของ (E02):** จะบังคับ `sign_in_provider != 'anonymous'` ไหม |
| 7 | minor | `firebase` อยู่ใน `dependencies` ทั้งที่มีแค่ test ใช้ | คงไว้: E01-S09 (client sync) ใช้ทันที |
| 8 | note | rules จำกัดขนาด `payload` ไม่ได้ | ข้อจำกัดของ Firestore rules; เพดานคือ 1 MiB/เอกสาร ระบุใน test header |
| 9 | note | `leave` rule ข้อ "count ลดทีละ 1" บน group ถูกบังด้วย member-delete rule (batch เดียวกันบังคับ -1 อยู่แล้ว) จึง mutation แยกไม่ได้ | ซ้ำซ้อนโดยออกแบบ (defense in depth) ไม่ใช่ช่องโหว่ |
| 10 | nit | log emulator แสดง evaluation error บนหลาย case ที่ deny | ใน prod rules error = deny; ปลอดภัย (fail closed) |

## QA notes

## คำถามเจ้าของ

**คำตอบเจ้าของ (2026-10-03):**
- D4 → **คง overrides grpc-js ^1.14.5 / basic-ftp ^6.2.1 จนกว่า upstream จะแก้**

**คำตอบเจ้าของ (2026-10-03) (D-56):** รออัปเกรด Blaze — ยังไม่ deploy rules; ทำ E01-S07 ก่อน
