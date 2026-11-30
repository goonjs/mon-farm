# Story E01-S32: จำการเข้าสู่ระบบบนเบราว์เซอร์ที่เปิด IndexedDB ไม่ได้

Status: Review → merged (PR #280 → `dev` 7e71285 2026-11-30, รีวิวผ่าน, CI + Deploy Dev ผ่าน · AC ติ๊กครบพร้อมหลักฐาน · ยังไม่ Done: เหลือข้อ "เจ้าของทดสอบ" ใน Verification — รอลีดตัดสินว่าจะ Done เลยหรือรอเจ้าของ) — เดิม: Ready (owner agreed AC 2026-11-30, แดชบอร์ด `answers/s32-ac` 2026-11-30T06:18:34Z: "ก · (แนะนำ) ตกลง AC และม็อกอัพ · Weight แบ่งครึ่งกับ S28: S28 จาก 0.32 เหลือ 0.16, S32 ได้ 0.16" · ที่มา `answers/s28-x2` 2026-11-29T22:46:29Z: "ก · เก็บ login ด้วย · story แยก (แนะนำ)")
Weight: 0.16 (แบ่งครึ่งจาก E01-S28 ตาม `answers/s32-ac`: E01-S28 0.32 → 0.16 · เส้น Weight ของ S28 แก้บน branch `feature/e01-s28-r3-version-gate`)
เงื่อนไขไปขั้นถัดไป: ลีดตัดสินข้อ "เจ้าของทดสอบ" (ทำต่อ หรือให้ Done ได้เลยเพราะไม่ critical) → Done · ใคร: ลีด (และเจ้าของถ้าต้องทดสอบ) · รอ: ลีด

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- ที่มา: E01-S28 รอบสาม คำถาม S28-X2 — S28-AC14 ย้ายเฉพาะ event ไป localStorage เมื่อเปิด IndexedDB ไม่ได้;
  การเข้าสู่ระบบยังอยู่ในหน่วยความจำ จึงต้องเข้าสู่ระบบใหม่ทุกครั้งที่โหลดหน้า (ต้องมีเน็ต) และแถบ "ไม่ได้บันทึกถาวร" ยังขึ้นแม้ข้อมูลอยู่ครบ
- ขึ้นกับ: **E01-S28 รอบสาม merge เข้า `dev` ก่อน** (`LocalStorageStore` ใน `src/store/store.web.ts` และลำดับ IndexedDB → localStorage → หน่วยความจำ อยู่บน branch นั้น ยังไม่อยู่บน `dev`)
- โค้ดเดิม: `src/store/account.web.ts` (`WebAccountStore.pick()` เปิด IndexedDB ไม่ได้ → `MemoryAccountStore` + `markNotDurable`),
  `src/store/account.ts` (port `AccountStore`), `src/store/durability.ts`, `src/v2/storage-warning.tsx`
- Firebase Auth บนเว็บเก็บสถานะเองอยู่แล้ว (`src/auth/firebase-web.ts`: `indexedDBLocalPersistence` แล้ว `browserLocalPersistence`) — story นี้ไม่แตะ
- Mockup: `docs/ux/mockups/e01-s32-login-localstorage.html` · ภาพรายจอ `docs/ux/screenshots/e01-s32/p-a.png` … `p-e.png` (`npm run check:mockup` ผ่านทั้ง 5 จอ)

## Description

บนเบราว์เซอร์ที่เปิด IndexedDB ไม่ได้ (โหมดส่วนตัวบางตัว) ให้เก็บการเข้าสู่ระบบ กลุ่มที่อยู่ และงานที่รอส่งของบัญชี ใน localStorage
แบบเดียวกับที่ E01-S28 ทำกับ event · ผลที่คนเห็น: โหลดหน้าใหม่แล้วยังอยู่ในกลุ่มเดิม ไม่ต้องเข้าสู่ระบบใหม่ (ใช้ได้แม้ไม่มีเน็ต) และแถบเตือนหายไป
ไม่มีจอใหม่ ไม่มีคำใหม่ · เฉพาะเว็บ — แอป Android เก็บใน SQLite อยู่แล้ว

## Acceptance criteria (เจ้าของตกลง 2026-11-30)

- [x] **LS-1** เปิด IndexedDB ไม่ได้ แต่เขียน localStorage ได้: การเข้าสู่ระบบ (`saveUser`), กลุ่ม (`createGroup`, `saveMemberships`) และงานที่รอส่ง (`pendingOps`, `completeOp`)
  เก็บใน localStorage key เดียว `mon-farm:account` (ข้อความ JSON เดียว ไม่ใช่ key `mon-farm-v1:` ที่ `cleanUpLegacy` ลบ) · ไม่เรียก `markNotDurable` (mockup C)
  · หลักฐาน: vitest `src/store/account-local.test.ts` (saveUser, createGroup, saveMemberships, pendingOps, completeOp)
- [x] **LS-2** โหลดหน้าใหม่ (มีหรือไม่มีเน็ต): เปิดเข้าหน้าแรกของกลุ่มเดิม ไม่ขึ้นหน้าเข้าสู่ระบบ (mockup D) · ข้อมูลการขายและเงินอยู่ครบ (S28-AC14)
  · หลักฐาน: e2e `e2e/v2-store.spec.ts` › E01-S32 (โหลดใหม่ ออฟไลน์ → หน้าแรกกลุ่มเดิม) · `docs/ux/screenshots/e01-s32/build/d-home-after-reload-offline.png`
- [x] **LS-3** เมื่อทั้ง event และบัญชีอยู่ใน localStorage และไม่มีอะไรเขียนล้ม ไม่มีแถบ "ไม่ได้บันทึกถาวร" (mockup C)
  · หลักฐาน: e2e ไม่มี `storage-warning` · `c-home-no-warning.png`, `pair-c-home-no-warning.png`
- [x] **LS-4** ใช้ localStorage ไม่ได้ด้วย (ทดลองเขียนแล้วล้ม): เหมือนวันนี้ — เก็บในหน่วยความจำ + แถบเตือน ไม่หยุดการใช้งาน (S28-Q7 = ข, mockup E)
  · หลักฐาน: vitest `probe()` ล้ม → หน่วยความจำ + `markNotDurable` · e2e › localStorage blocked · `e-no-storage.png`
- [x] **LS-5** เขียนล้มกลางทาง (เต็ม): เข้าสู่ระบบยังใช้ได้ในแท็บนี้จนโหลดใหม่ + แถบเตือน (เหมือนกรณี IndexedDB วันนี้) ·
  สร้างกลุ่มหรือบันทึกกลุ่มที่เก็บไม่ได้ = ไม่สำเร็จ ไม่เข้ากลุ่มที่โหลดใหม่แล้วจะลืม (สัญญาเดิมของ `AccountStore`)
  · หลักฐาน: vitest `setItem` ล้มกลางทาง → user อยู่ในแท็บ + เตือน, `createGroup` reject
- [x] **LS-6** อ่าน-เขียนแต่ละครั้งอ่านค่าใหม่แล้วเขียนกลับในขั้นเดียว (ไม่มี await ระหว่างกลาง) ให้แท็บที่สองไม่ทับของกันเงียบๆ ·
  กลุ่มกับงาน `create_group` เขียนพร้อมกันหรือไม่เขียนเลย · กลุ่มที่มีอยู่แล้วใน `createGroup` = ไม่สำเร็จ ไม่ทับ (เหมือน `add` ของ IndexedDB)
  · หลักฐาน: vitest สอง store บน storage เดียวเขียนสลับกันไม่หาย
- [x] **LS-7** อ่านไม่ออก (JSON เสีย) ไม่ถือว่า "ยังไม่เคยเข้าสู่ระบบ" ไม่เขียนทับ — ทำตาม `user()`/`memberships()` เดิม (ลองสองครั้งแล้วแจ้งว่าอ่านเครื่องไม่ได้ ให้ลองใหม่)
  · หลักฐาน: vitest JSON เสีย → `user()` reject ไม่คืน null · mutation check ของผู้รีวิวตก 1 ข้อ
- [x] **LS-8** เลือกที่เก็บครั้งเดียวตอนเปิดหน้า: IndexedDB ก่อนเสมอ · ไม่ย้ายข้อมูลระหว่าง IndexedDB กับ localStorage · ไม่มี event ใหม่ ไม่เปลี่ยน schema ของ event log หรือ Firestore · ไม่มีแพ็กเกจใหม่
  · หลักฐาน: `WebAccountStore.pick()` เลือกครั้งเดียว IndexedDB ก่อน · รีวิว #280: ไม่แตะ schema event log / Firestore ไม่มีแพ็กเกจใหม่

## Offline / sync behavior

- ใช้ได้ครบตอนไม่มีเน็ต: โหลดหน้าใหม่แล้วเข้ากลุ่มเดิมได้เลย (LS-2) — วันนี้บนเบราว์เซอร์แบบนี้ทำไม่ได้
- งาน `create_group` ที่รอส่งอยู่ใน localStorage จนเซิร์ฟเวอร์ยืนยัน แล้วค่อยลบ (`completeOp`) ส่งก่อน event ของกลุ่มนั้นตามเดิม (E01-S09)
- ไม่มี conflict ใหม่: ข้อมูลบัญชีอยู่ในเครื่องนี้เครื่องเดียว

## Test plan

_Tests below are written to fail first (TDD), then implemented to green._

- [x] Vitest (`account.web.test.ts`): IndexedDB เปิดไม่ได้ + localStorage ปลอม → บันทึก user แล้วสร้าง store ใหม่ (= โหลดหน้า) ยังอ่าน user, กลุ่ม, งานรอส่งได้ · ไม่เรียก `markNotDurable` (แดงบนโค้ดเดิม: วันนี้ได้ null)
- [x] Vitest: localStorage ทดลองเขียนล้ม → หน่วยความจำ + `markNotDurable` (LS-4) · `setItem` ล้มกลางทาง → user อยู่ต่อในแท็บ + เตือน, `createGroup` reject (LS-5)
- [x] Vitest: `createGroup` กลุ่มซ้ำ reject และไม่เปลี่ยนค่า · สอง store บน storage เดียว (สองแท็บ) เขียนสลับกันไม่หาย (LS-6) · JSON เสีย → `user()` reject ไม่คืน null (LS-7)
- [x] Playwright (web build จริง): ปิด IndexedDB ด้วย init script → เข้าสู่ระบบด้วยตัวทดสอบ → สร้างกลุ่ม → โหลดหน้าใหม่แบบ offline → อยู่หน้าแรกของกลุ่มเดิม ไม่มี `storage-warning` (LS-2, LS-3)
- [x] ภาพก่อน/หลังบน build จริง 390×844 วางคู่ mockup A–E + overflow check

## คำถามเจ้าของ (ตอบแล้ว 2026-11-30: S32-W = ก · ★ = ทีมแนะนำ = ที่เลือก)

**S32-W — Weight ของ story นี้ (กฎ freeze: งานใหม่ต้องแบ่งจาก story เดิมของ epic เดียวกัน)**
- ★ ก. แบ่งจาก E01-S28 ครึ่งต่อครึ่ง: E01-S28 0.32 → 0.16 · E01-S32 0.16 — งานนี้มาจาก S28-X2 ของ E01-S28 โดยตรง
- ข. แบ่งจาก E01-S28 น้อยกว่า: E01-S28 0.32 → 0.22 · E01-S32 0.10 — งานเล็กกว่า S28 (ไม่มีจอใหม่)

(ตัวเลข 0.32 ของ E01-S28 เป็นค่าหลัง PR ของ E01-S31 merge · epic E01 ยังรวม 17)

## Verification

- [x] Sandbox run performed: vitest `src/store/account-local.test.ts` (LS-1..LS-8) · build เว็บจริง + Playwright phone-portrait ทั้งชุด 298 ผ่าน 5 ข้าม · e2e ใหม่ใน `e2e/v2-store.spec.ts` (ไฟล์ที่ CI รันอยู่แล้ว)
- [x] Screenshots — ทุกภาพจาก Playwright script ที่ 390×844 · `docs/ux/screenshots/e01-s32/build/`: C `c-home-no-warning.png` · D `d-home-after-reload-offline.png` · E `e-no-storage.png`
  · วางคู่ mockup: `build/pair-<จอ>.png` · ต่างจาก mockup: ป้ายหัวจอ "ไม่มีเน็ต" ใน D เป็นป้ายซิงก์เดิมของแอป ไม่อยู่ในงานนี้ ·
  จอ E: แถบเตือนเหมือน mockup แต่ script อยู่บนหน้าเข้าสู่ระบบ เพราะเข้าสู่ระบบ Google จริงไม่ได้ใน script (mockup E = หลังเข้าสู่ระบบแล้ว)
  · ตอบผู้รีวิว #280 (2026-11-30, ทีม dev 5):
    - **ภาพ D ป้าย "ซิงก์แล้ว" ไม่ใช่ "ไม่มีเน็ต" ตาม mockup** — ไม่ใช่เพราะถ่ายเร็วไป ป้ายซิงก์ของแอปไม่มีสถานะ "ไม่มีเน็ต" เลย
      (`src/sync/status.ts`: มีแค่ ซิงก์แล้ว / รอส่ง / ผิดพลาด / ข้อมูลขัดกัน · ออฟไลน์ไม่ใช่ความผิดพลาด D-3) · ตอนถ่ายไม่มีอะไรรอส่ง จึงเป็น "ซิงก์แล้ว" ถูกต้อง ·
      ป้าย "ไม่มีเน็ต" ใน mockup D เป็นการวาดของ mockup เหมือน E/G ของ E01-S31 — ไม่อยู่ในงานนี้ ไม่ถ่ายใหม่
    - **ภาพ E เป็นหน้าเข้าสู่ระบบ ไม่ใช่หน้าแรก** — เมื่อเปิด IndexedDB ไม่ได้และเขียน localStorage ไม่ได้ เครื่องไม่มีที่เก็บบัญชีเดิม
      เปิดหน้าใหม่จึงเริ่มที่หน้าเข้าสู่ระบบเสมอ (ตรงกับ LS-4: หน่วยความจำ + แถบเตือน) · script เข้าสู่ระบบ Google จริงไม่ได้ จึงถ่ายได้แค่จุดนี้ ·
      สิ่งที่ AC ตรวจคือแถบเตือน "ไม่ได้บันทึกถาวร" ซึ่งตรงกับ mockup E
- [ ] เจ้าของทดสอบ (script ทำไม่ได้): เข้าสู่ระบบ Google บนเบราว์เซอร์ที่เปิด IndexedDB ไม่ได้ (เช่น โหมดส่วนตัวบางตัว) → โหลดหน้าใหม่ → ยังอยู่หน้าแรกของกลุ่ม ไม่มีแถบเตือน

## Dev notes

- 2026-11-29 (ทีม dev 4) ร่างเอกสาร + mockup ไม่มีโค้ด · เลข story จากลีด (Lead 7)
- 2026-11-30 เจ้าของตกลง AC + mockup และ Weight (S32-W ก) → Ready · Weight 0.16
- ทำตามแบบ `LocalStorageStore` ของ E01-S28 (`probe()`, snapshot JSON เดียว, `fail()` ไปหน่วยความจำ) — คลาสใหม่ `LocalStorageAccountStore` ใน `account.web.ts` หรือไฟล์ `.web.ts` ข้างกัน
  (guard `device-settings-guard.test.ts` อนุญาต localStorage ใน `store/*.web.ts` อยู่แล้ว — ตรวจแล้วบน branch S28 `fe61d08`)
- ข้อมูลใน localStorage: `userId`, ชื่อ, identity (provider + subject), รายการกลุ่ม, งาน `create_group` — ไม่มี token (Firebase Auth เก็บของมันเอง)
- อาจเป็น PR critical: แตะที่เก็บข้อมูล sync ของบัญชี (`pendingOps`) — ผู้รีวิวตัดสินตามรายการใน `AGENTS.md`
- 2026-11-30 (ทีม dev 4) โค้ด: `LocalStorageAccountStore` ใน `src/store/account.web.ts` (key `mon-farm:account`, JSON เดียว `{session, memberships, pendingOps}`, อ่าน-เขียนในขั้นเดียว)
  · `WebAccountStore.pick()`: IndexedDB → localStorage (ทดลองเขียนก่อน) → หน่วยความจำ + เตือน · เขียนล้ม: sign-in เก็บในแท็บ + เตือน, กลุ่ม = ไม่สำเร็จ · JSON เสีย = อ่านไม่ได้ (โยน error) ไม่เขียนทับ
  · ไม่เปลี่ยน schema ของ event log หรือ Firestore · แตะที่เก็บบัญชีและงาน `create_group` ที่รอส่ง (sync) — ผู้รีวิวตัดสินว่า critical หรือไม่

## Code review

- Reviewer (separate agent/session): session_01LA7pk9JeYeEBEjHoxGLJjq — https://github.com/goonjs/mon-farm/pull/280#pullrequestreview-6112562356 · head `53558f1` · ผ่าน · ไม่ critical
- Findings: blocking 0 · non-blocking 4 — (1) ภาพ D ป้าย "ซิงก์แล้ว" ไม่ตรง mockup "ไม่มีเน็ต" · (2) ภาพ E เป็นหน้าเข้าสู่ระบบ · (3) IndexedDB เปิดไม่ได้ชั่วคราวครั้งหนึ่ง บัญชีไปอยู่ localStorage ว่าง ไม่ย้ายกลับ (ตาม LS-8) · (4) AC ยังไม่ติ๊ก
- Resolution: (1)(2) อธิบายในหัวข้อ Verification · (3) เป็นไปตาม LS-8 ที่เจ้าของตกลง บันทึกไว้ · (4) ติ๊กพร้อมหลักฐาน (2026-11-30, ทีม dev 5) · merge PR #280 → `dev` 7e71285 2026-11-30T12:58:23Z · Deploy Dev ผ่าน https://github.com/goonjs/mon-farm/actions/runs/46423734750

## QA notes
