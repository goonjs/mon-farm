# Story E02-S03: เชิญเจ้าของร่วม → ตอบรับ

Status: Ready (เดิม · คำตอบเจ้าของ 2026-10-03 อยู่ใน §คำถามเจ้าของ — คำ AC ไม่ได้แก้ · E02 spec 2026-11-30: เพิ่ม id + เทสต์ต่อ AC, หมายเหตุ M, mockup `docs/ux/mockups/e02-spec.html` §I · ยังไม่ได้สร้าง: ไม่มี `functions/`, ปุ่มเข้าร่วมด้วยรหัสยังกดไม่ได้ · deploy functions ติด Blaze — เจ้าของตอบแล้ว: อยู่กับ Firebase และเปิด Blaze (`answers/Q-E02-1b` saved_at 2026-12-01T04:16:13.312Z คำต่อคำ: "ก · (แนะนำ) อยู่กับ Firebase ใน V1 เปิด Blaze พร้อมแจ้งเตือนงบ เพื่อเปิดระบบเชิญและรูป — ไม่ต้องรื้อของที่ใช้ได้แล้ว V1 ไม่เลื่อน ย้ายทีหลังยังทำได้") · ยังรอเปิด Blaze จริงพร้อมแจ้งเตือนงบ · เดิม: รอเจ้าของตอบ Q-E02-1)
Weight: 2 (เดิม 1.67 · ได้คืนจาก E02-S02 2026-11-30)
เงื่อนไขไปขั้นถัดไป: Ready → In Progress: ลีดจัดคิวให้ทีม dev เริ่ม TDD บน Functions emulator (ไม่ต้องรอ Blaze) · ใคร: ทีม dev · รอ: ลีด · ไป Done ได้เมื่อ functions deploy จริงแล้ว — รอเปิด Blaze จริง (เจ้าของตอบ Q-E02-1b = ก แล้ว 2026-12-01) และอนุมัติ dependency `firebase-functions`/`firebase-admin` · เดิม: รอเจ้าของตอบ Q-E02-1 (อัปเกรด Blaze)

## Context

- Epic: `docs/epics/e02-access-farm-groups.md`
- PRD: ACC-2, ACC-4, ACC-5, SYNC-4
- Architecture: "2026-10-02 — Direction"; E01-S08 (rules)
- ขึ้นกับ: E02-S02, E01-S09

## คำอธิบาย

สมาชิกสร้างรหัสเชิญ 6 หลัก แล้วส่งให้อีกคนเอง (เช่น ทาง LINE) ผู้ถูกเชิญ login แล้วพิมพ์รหัสในแอป
กลายเป็นเจ้าของสิทธิ์เท่ากัน และเห็นข้อมูลกลุ่มชุดเดียวกันหลัง sync

## Acceptance criteria

- [ ] **INV-1** สมาชิกสร้างรหัสเชิญ 6 หลักได้ แสดงรหัส + วันหมดอายุ พร้อมคัดลอก/แชร์ (เช่น ทาง LINE) (ACC-2, D-25) — เทสต์: vitest `functions/src/invite.test.ts` (createInvite: 6 หลัก, `expiresAt` = เวลาสร้าง + 7 วัน, ไม่ชนรหัสที่ยังใช้ได้, ผู้เรียกไม่ใช่สมาชิก → ปฏิเสธ) · jest `src/v2/account/invite-screen.test.tsx` (แสดงรหัส + วันหมดอายุไทย, คัดลอก → "คัดลอกแล้ว", แชร์เรียก Share API ด้วยข้อความตาม flow §4.2) · Playwright `e2e/invite-emulator.spec.ts` + ภาพจาก script เทียบ mockup I1 — การเปิด LINE จริงจากตัวแชร์ = เจ้าของตรวจบนเครื่อง (ต้องใช้ Android จริง)
- [ ] **INV-2** รหัสหมดอายุใน 7 วัน และใช้ได้ครั้งเดียว (D-25) — เทสต์: vitest `functions/src/invite.test.ts` บน Functions + Firestore emulator ด้วยนาฬิกาที่ฉีดได้: 7 วันลบ 1 วินาที → เข้าได้; 7 วันบวก 1 วินาที → `expired`; ใช้ครั้งที่สอง → `used`
- [ ] **INV-3** ผู้ถูกเชิญ login แล้วพิมพ์รหัส → เป็นสมาชิก `role: 'owner'` (ACC-4) — เทสต์: vitest `functions/src/invite.test.ts` (acceptInvite สร้าง `members/{uid}` `role: 'owner'` + `memberCount + 1` + `usedBy` ใน transaction เดียว) · jest `src/v2/account/join-screen.test.tsx` (ใส่ 6 ตัวด้วยแป้นของแอป/วางรหัส → เรียก acceptInvite → เก็บ membership ในเครื่อง → เข้ากลุ่ม) · ภาพ I3, I4, I6
- [ ] **INV-4** รหัสผิด / หมดอายุ / ใช้แล้ว / เป็นสมาชิกอยู่แล้ว / ลองผิดเกิน 5 ครั้งต่อชั่วโมง → ข้อความไทยบอกเหตุ และเข้ากลุ่มไม่ได้ — เทสต์: vitest `functions/src/invite.test.ts` (คืน `not-found` / `expired` / `used` / `already-member` / `too-many-attempts` หลังผิดครั้งที่ 5 ในชั่วโมง + เพดานรวมทั้งระบบ, ทุกกรณีไม่สร้าง member) · jest `src/v2/account/join-screen.test.tsx` (แต่ละรหัส error → ข้อความไทยตามตาราง flow §4.3 + ออฟไลน์) · ภาพ I5
- [ ] **INV-5** สร้างและตรวจรหัสผ่าน Cloud Functions `createInvite` / `acceptInvite` (D-31; architecture §Backend API) — client อ่าน/เขียน `invites` ไม่ได้ — เทสต์: rules `firestore/rules.test.ts` "invites and inviteAttempts are closed to clients" (มีแล้ว, ผ่านบน emulator) · vitest `functions/src/invite.test.ts` (เรียกผ่าน callable เท่านั้น)
- [ ] **INV-6** ไม่จำกัดจำนวนเจ้าของในกลุ่ม (คาดว่า 3 คน แต่ไม่บังคับ) (ACC-4) — เทสต์: vitest `functions/src/invite.test.ts` (คนที่ 4 และ 5 เข้าได้, `memberCount` 5) · jest: ไม่มีข้อความ "กลุ่มเต็ม"
- [ ] **INV-7** หลังตอบรับและ sync ผู้ถูกเชิญเห็นข้อมูลกลุ่มเดียวกับเจ้าของคนอื่น (SYNC-4) — เทสต์: Playwright `e2e/invite-emulator.spec.ts` (แบบ `e2e/sync-emulator.spec.ts`, Auth + Firestore + Functions emulator): ผู้ใช้ A สร้างกลุ่ม + การขาย → เชิญ → ผู้ใช้ B ใส่รหัส → B เห็นการขายเดียวกัน; ภาพจาก script
- [ ] **INV-8** คนที่ไม่ได้รับเชิญเข้ากลุ่มเองไม่ได้ — บังคับที่ rules (ACC-5, NFR-5) — เทสต์: rules `firestore/rules.test.ts` "joining and promotion" (มีแล้ว: เพิ่มตัวเองไม่ได้ · เพิ่มตัวเอง + เพิ่ม memberCount ใน batch เดียวไม่ได้ · เลื่อนตัวเองไม่ได้)
- [ ] **INV-9** ข้อความเชิญ/ตอบรับเป็นภาษาไทย — เทสต์: jest `invite-screen.test.tsx` + `join-screen.test.tsx` ตรวจข้อความไทยจาก `src/i18n/messages.ts` · ภาพ I1–I6 จาก script

- **สร้างแล้ว 2026-12-15 (ทีม 17 · branch `feature/e02-s03-invite-functions` · ส่วนเซิร์ฟเวอร์ เส้นทางปกติ · critical: `firebase.json` + package ใหม่ เจ้าของกด merge):** `functions/` (JS ล้วน ไม่มี build step) — `src/invite.js` (`createInvite` / `acceptInvite`: INV-1, INV-2, INV-3, INV-4, INV-6 ฝั่งเซิร์ฟเวอร์), `src/index.js` (callable ครอบบาง · region `asia-southeast1` เพราะ asia-southeast3 ยังไม่ยืนยัน M9), เทสต์ `functions/src/invite.test.js` ด้วย `node:test` บน Firestore emulator (รัน `npm --prefix functions test`) · **ต่างจากแผนในสตอรี่:** เทสต์เป็น `.js` ไม่ใช่ `.ts` และรันใน CI (ขั้น "Functions tests (invites)" ใน `ci.yml` หลังรีวิว PR #363; `scripts/ci-changes.mjs` นับ `functions/` เป็นเหตุให้รัน job emulator) · **ยังไม่ทำ:** INV-5 ผ่าน Functions emulator จริงจาก client (`httpsCallable`), INV-7 (e2e), INV-9 และหน้าจอเชิญ/ใส่รหัส · deploy จริงรอ Blaze

### หมายเหตุ M (E02 spec 2026-11-30 — เทียบกับแอปจริงบน `dev` `e8079bc`; ไม่แก้คำ AC)

- **M1 สิ่งที่มีแล้ว:** rules ปิด `invites` / `inviteAttempts` และกันคนนอกเพิ่มตัวเอง (`firestore.rules` บรรทัด 57–68, 81–82; เทสต์ใน `firestore/rules.test.ts`) · หน้าเริ่มใช้งานมีแถว "เข้าร่วมด้วยรหัสเชิญ" แต่กดไม่ได้ ("เปิดให้ใช้เร็ว ๆ นี้", `src/v2/account/group-start-screen.tsx`; ภาพ `docs/ux/screenshots/v2/e02-spec/before/01-group-start-join-disabled.png`) · การเก็บกลุ่มที่ได้จากเซิร์ฟเวอร์ลงเครื่อง (`AccountStore.saveMemberships`, E02-S05) และการดึงข้อมูลกลุ่มครั้งแรก (`src/sync/first-pull.ts`) ใช้ต่อได้หลังตอบรับ
- **M2 สิ่งที่ยังไม่มี:** โฟลเดอร์ `functions/` (createInvite / acceptInvite), หน้าเชิญ, หน้าใส่รหัส, ทางเข้าจากเมนู ☰ — mockup `docs/ux/mockups/e02-spec.html` §ทางเข้า + §I (ภาพ `docs/ux/screenshots/v2/e02-spec/mockup/pG1.png`, `pG2.png`, `pI1.png`…`pI6.png`)
- **M3 ทางเข้า — ทีมเลือก (ตาม `flow-farm-v1.1.0.html` หน้า 1 ที่เมนู ☰ มีการ์ด "กลุ่มฟาร์ม" บนสุด และคำตอบเจ้าของ ?2 ใน E02-S04 "ปุ่มเมนู ☰"):** v2 ไม่มีหน้า "ตั้งค่า" แยก flow §4.1 "ตั้งค่า ▸ กลุ่มฟาร์ม" จึงเป็น เมนู ☰ ▸ การ์ดกลุ่มฟาร์ม ▸ หน้า "กลุ่มฟาร์ม" (แถว เชิญเจ้าของร่วม › · เข้าร่วมกลุ่มอื่นด้วยรหัส ›) — ทั้งแถวแตะได้ ไม่มีปุ่มคำในวงกลม (AGENTS.md 2026-11-06)
- **M4 role — v2 ต่างจาก AC:** `src/core/group.ts` มี `Role = 'owner' | 'member'` พร้อมคอมเมนต์ "`member` joins through an invite" และ rules test ใช้ `member` เป็นข้อมูลตั้งต้น · AC INV-3 + ACC-4 ชนะ: acceptInvite เขียน `role: 'owner'` เสมอ; ทีม dev แก้คอมเมนต์นั้นตอนสร้าง (ทีมเลือก ตาม ACC-4 "เป็น `owner` เสมอใน V1")
- **M5 ใส่รหัส — ทีมเลือก (ตาม E01-S20 แป้นตัวเลขของแอป + flow §4.3):** 6 ช่อง ใส่ด้วยแป้นของแอป ไม่ใช้คีย์บอร์ดของเครื่อง; "วาง" ตัดช่องว่าง/ขีดออก; ปุ่มกดไม่ได้จนครบ 6 ตัว และบอกในปุ่ม ("ใส่รหัสให้ครบ 6 ตัว") แทนประโยคเตือน (กฎ summary-lines ข้อ 3)
- **M6 คนใหม่ยังไม่มีกลุ่ม — ทีมเลือก (ตาม persona: คนที่ 2–3 ของครอบครัวมาทางรหัสเชิญ):** หน้าเริ่มใช้งานเรียง "มีรหัสเชิญ 6 หลัก" ก่อน "สร้างกลุ่มฟาร์มใหม่" (ภาพ I3) กันการสร้างกลุ่มที่สองโดยไม่ตั้งใจ
- **M7 ข้อเสนอเดิมใน flow §8 — ทีมเลือก ไม่ถามเจ้าของ:** P2 (กลุ่มที่สร้างตอนออฟไลน์ยังส่งไม่ขึ้น → ข้อความ "กลุ่มนี้ยังส่งขึ้นไม่เสร็จ ต่อเน็ตรอสักครู่แล้วลองอีกครั้ง") นับเป็นข้อความไทยบอกเหตุของ INV-1 ไม่ใช่ AC ใหม่; P4 ข้อความแชร์มีที่อยู่เว็บของแอปที่เปิดอยู่ (ชื่อแอปยังไม่ตั้ง จึงใช้ "แอปสวนยาง"); Q2 (ดู/ยกเลิกรหัสเดิม) ไม่ทำใน MVP — สร้างรหัสใหม่ได้เสมอ (ตาม flow ★ และ YAGNI)
- **M8 Blaze — ติดเรื่องเงิน (ถามเจ้าของ Q-E02-1):** Cloud Functions ต้องใช้แผน Blaze; แผนยังไม่อัปเกรด (PRD D-48, D-84) และเจ้าของตอบเรื่อง Blaze ล่าสุด "ข · ยังไม่ เน้น data" (2026-11-21/22, อ้างใน `e01-s28-finance-sync.md`) · ทีมเลือก: สร้างและเทสต์ทั้งหมดบน emulator ได้เลย ส่วน deploy และ INV-7 บนเซิร์ฟเวอร์จริงรอคำตอบ · การเพิ่ม `functions` emulator ใน `firebase.e2e.json` และ CI เป็น path critical ตามกฎ merge
- **M9 ไม่ได้ตรวจ:** ว่า Cloud Functions รองรับ asia-southeast3 (D-48 "ยังไม่ได้ตรวจ"); การ login Google จริงสองบัญชี (ต้องใช้บัญชีจริง — เจ้าของตรวจบนเครื่อง ถ้าต้องการ)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `Q-E02-1b` 2026-12-01T04:16:13.312Z: "ก · (แนะนำ) อยู่กับ Firebase ใน V1 เปิด Blaze พร้อมแจ้งเตือนงบ เพื่อเปิดระบบเชิญและรูป — ไม่ต้องรื้อของที่ใช้ได้แล้ว V1 ไม่เลื่อน ย้ายทีหลังยังทำได้"
  → ระบบเชิญใช้ Firebase ใน V1 (เปิด Blaze พร้อมแจ้งเตือนงบ) ไม่ย้ายไป Cloudflare · บันทึกที่สตอรี่นี้เท่านั้น ไม่แก้ architecture.md / AGENTS.md (critical) · การเปิด Blaze และตั้งงบเป็นงานของเจ้าของ/ลีด
- `E02-q-cancel-invite-code` 2026-12-01T05:03:00.146Z: "ก · (แนะนำ) ไม่ต้องมีใน V1 — ส่งเองให้คนในครอบครัวทาง LINE รหัสหมดอายุเองใน 7 วัน"
  → ไม่มีปุ่มยกเลิกรหัสเชิญใน V1 · ส่งรหัสเองทาง LINE รหัสหมดอายุเองใน 7 วัน

- เจ้าของ 2026-12-16 (ในแชตกับทีม 17 ผ่านลีด) คำต่อคำ: "let's use the login เข้ากลุ่มส่วนครอบครัวด้วย name@gmail.com I agree with you on the message on the success screen. Safeguard and recovering from the wrong account that is it known gap."
  → หน้าใส่รหัส (I4) บอกบัญชีที่ล็อกอินอยู่ ก่อนใส่รหัส: "ล็อกอินเข้ากลุ่มด้วย name@gmail.com" (ตอนนี้ยังไม่รู้ชื่อกลุ่ม จึงไม่มีชื่อกลุ่มในบรรทัดนี้ — *ทีมอ่านคำเจ้าของ*) · หน้าสำเร็จ (I6): "เข้ากลุ่ม สวนครอบครัว ด้วย name@gmail.com" · ช่องว่างที่รู้แล้วและยังไม่ทำ: ถ้าเข้าผิดบัญชี รหัสถูกใช้ไปแล้ว ต้องขอรหัสใหม่ และยังไม่มีการออกจากกลุ่ม (PSL-3)

## Offline / sync behavior

- การสร้างรหัสและการตอบรับต้องมีเน็ต (ผ่าน Cloud Functions) — ขึ้นข้อความไทยชัดเจนเมื่อออฟไลน์
- หลังตอบรับ ข้อมูลกลุ่มดึงลงมาเก็บในเครื่องแล้วใช้ออฟไลน์ได้ (ACC-6)

## Test plan

- [ ] Functions emulator: รหัสถูก → เข้าได้; ไม่มี/ใช้แล้ว/หมดอายุ (เกิน 7 วัน)/เป็นสมาชิกแล้ว/เกินเพดานความพยายาม → เข้าไม่ได้
- [ ] rules test บน emulator: client เขียน `members` ของกลุ่มคนอื่นเอง หรืออ่าน/เขียน `invites` ไม่ได้
- [ ] jest-expo: หน้าจอเชิญ + ตอบรับ, สถานะออฟไลน์
- [ ] integration: 2 ผู้ใช้บน emulator — เชิญ → ตอบรับ → เห็นการขายเดียวกัน

## ต้องให้เจ้าของทำ/อนุมัติ

- อนุมัติ dependency ฝั่งเซิร์ฟเวอร์ (`firebase-functions`, `firebase-admin`) ตาม gate และอนุมัติ deploy functions (ค่าใช้จ่ายอยู่ใน free tier ตามประมาณการ)

## หมายเหตุเทคนิค

- ตัดสินแล้วใน E01-S01: rules อย่างเดียวจำกัดอัตราการเดาไม่ได้ (เดารหัส 6 หลักสำเร็จในราว 3 ชั่วโมง) → ใช้ Cloud Functions 2 ตัว (D-31)

## คำถามเจ้าของ

- วิธีเชิญ: ลิงก์ / รหัส / ระบุอีเมล Google
- คำเชิญหมดอายุไหม ใช้ได้กี่ครั้ง
- จำกัดจำนวนเจ้าของในกลุ่มไหม

**คำตอบเจ้าของ (2026-10-03):**
- รหัส 6 หลัก — เลือกเพราะสร้างถูกกว่าลิงก์: ไม่ต้องทำ Android deep link / assetlinks
- เจ้าของส่งรหัสให้เอง (เช่น ทาง LINE) ผู้ถูกเชิญพิมพ์รหัสในแอป
- รหัสหมดอายุใน 7 วัน ใช้ได้ครั้งเดียว
- ไม่จำกัดจำนวนเจ้าของ (3 คนคือขนาดที่คาดไว้ ไม่บังคับ)
- (ระหว่างทบทวน E01-S01) ตรวจรหัสด้วย **Cloud Functions 2 ตัว** แทน rules อย่างเดียว เพราะ rules กันการเดาไม่ได้ (D-31)

## Verification

## Dev notes

## Code review

## QA notes
