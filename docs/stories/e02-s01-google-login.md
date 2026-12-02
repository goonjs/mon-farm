# Story E02-S01: Google Login + ใช้ออฟไลน์ต่อได้หลัง login

Status: Review ((ข) ต้องเจ้าของตรวจบนเครื่อง: login Google จริงบนเว็บ dev และบัญชีเดียวกันบน 2 เบราว์เซอร์ได้ `userId` เดียวกัน (ขั้น 1, 3, 10 ของ E01-S27) · ยังขาด: token หมดอายุแล้ว sync กลับมาเอง ยังไม่มีเทสต์ · `e2e/auth-emulator.spec.ts` ยังไม่เคยรันผ่าน · Android sign-in ไม่อยู่ใน V1 (เจ้าของตอบ `answers/E01-q-phone-install` saved_at 2026-11-30T23:15:39.147Z ("… แล้วค่อยทำแอป Android หลัง V1 …") และ `answers/E02-q-android-login-done` saved_at 2026-12-01T04:43:34.216Z คำต่อคำ: "ข · ปิดงานเว็บก่อน ส่วน Android ไปทำพร้อมงานแอป Android")) · เดิม: Review ((ข) ต้องเจ้าของตรวจบนเครื่อง — M1 sweep 2026-11-30: login Google จริงบนเว็บ dev และบัญชีเดียวกันบน 2 เบราว์เซอร์ได้ `userId` เดียวกัน ยังไม่มีใครเห็น (ทำตามขั้น 1, 3, 10 ของ E01-S27) · ที่ยังขาดหลังจากนั้น: Android sign-in (ขึ้นกับ E01-S06) · token หมดอายุแล้ว sync กลับมาเอง ยังไม่มีเทสต์ · `e2e/auth-emulator.spec.ts` ยังไม่เคยรันผ่าน) · เดิม: Review (คัดแยก 2026-11-30: ส่วนเว็บสร้างแล้วใน #92 `9f39656` ผ่าน e02-v2-login-groups · #67 รุ่น v1 ปิดไม่ merge · ขาด: Android sign-in (รอ E01-S06) และตรวจ AC ในไฟล์นี้ทีละข้อ) · M1 ตามกฎเจ้าของ 2026-11-30 (ผ่านลีด: ทดสอบด้วย script ให้มากที่สุด): คงให้เจ้าของ: ต้องใช้บัญชี Google จริง agent ทดสอบไม่ได้ (ส่วนที่ script ทำได้ = e2e/auth-emulator.spec.ts)
Weight: 2 (เดิม 1.67 · ได้คืนจาก E02-S02 ที่ Superseded 2026-11-30 · epic E02 ยังรวม 10)

> สร้างบน v2 shell ใน story [`e02-v2-login-groups.md`](e02-v2-login-groups.md) — พฤติกรรมตาม story นี้ไม่เปลี่ยน

## Context

- Epic: `docs/epics/e02-access-farm-groups.md`
- PRD: ACC-1, ACC-6, NFR-5 · D-2
- Architecture: "2026-10-02 — Direction" แถว *Auth* (Firebase Auth; `linkWithCredential` สำหรับผู้ใช้คนเดียว)
- ขึ้นกับ: E01-S02 (`actor.userId`), E01-S06 (dev client), E01-S07 (โปรเจกต์ Firebase)
- ปรับตาม D-34 (2026-10-03)

## คำอธิบาย

login ด้วย Google บนเว็บและ Android ผ่าน Firebase Auth; ผู้ใช้เชิงตรรกะ (`users/{userId}`) หนึ่งคนผูกตัวตน login ได้หลายแบบ
เพื่อให้เพิ่ม LINE ภายหลังไม่สร้างผู้ใช้ซ้ำ (LINE ไม่อยู่ใน story นี้)
ต้อง login ก่อนใช้งานครั้งแรก — ยังไม่ login บันทึกข้อมูลไม่ได้; ไม่มีปุ่มออกจากระบบ (logout) ใน MVP

## Acceptance criteria

- [ ] login ด้วย Google ได้ทั้งเว็บและ Android (ACC-1)
  หมายเหตุ M1: story รุ่น v2 (`e02-v2-login-groups.md`) ตัด Android ออกไปไว้กับ E01-S06 และ E01-S06 ยัง Ready (ยังไม่เคยรันบนเครื่องจริง) · เว็บสร้างแล้วใน #92 แต่ login จริงบนเว็บ dev ยังไม่มีใครบันทึกว่าเห็น — รอลีดตัดสินว่าส่วน Android ยังเป็นเงื่อนไข Done ของ story นี้ไหม
- [x] เปิดแอปครั้งแรกยังไม่ login → ขึ้นหน้า login เท่านั้น บันทึกข้อมูลใด ๆ ไม่ได้ (ACC-6) — ✓ `src/v2/account/account-gate.test.tsx:63` + `src/__tests__/e02-stamping.test.tsx:58` (ไม่มีคน login = ไม่บันทึก) + e2e `e2e/v2-account.spec.ts:26` บน dev `f7b42ac` · #92 `9f39656`
- [x] ครั้งแรกออฟไลน์ (ยังไม่เคย login) → ข้อความไทยบอกว่าต้องต่อเน็ตเพื่อ login ครั้งแรก — ✓ `account-gate.test.tsx:99` + e2e `v2-account.spec.ts:26` + ภาพ `docs/ux/screenshots/ui-v2/account/02-sign-in-offline.png` · #92 `9f39656`
- [ ] บัญชี Google เดียวกันบน 2 เครื่อง → `userId` เดียวกัน; โมเดลเก็บรายการตัวตนที่ผูกไว้ แยกจาก `userId` (ACC-1)
  หมายเหตุ M1: โมเดลมีเทสต์แล้ว (`src/core/user.test.ts:18` "the same Google account on two devices is the same user") แต่ยังไม่มีหลักฐานผ่านการ login จริง (เหตุผลเดียวกับที่ `e02-v2-login-groups.md` ไม่ติ๊ก) — ดูได้จากขั้น 3 ของ E01-S27
- [x] หลัง login ครั้งแรก ปิด-เปิดแอปในโหมดเครื่องบินยังเข้าใช้งานได้ ไม่ต้อง login ใหม่ (ACC-6) — ✓ `account-gate.test.tsx:168` + e2e `v2-account.spec.ts:50` · #92 `9f39656`
- [x] event ใหม่หลัง login มี `actor.userId` = ผู้ใช้นี้ (E01-S02, SYNC-9) — ✓ `src/__tests__/e02-stamping.test.tsx:27`, `:45` + `src/store/session.test.ts:20` + e2e `v2-account.spec.ts:108` · #92 `9f39656`
- [ ] token หมดอายุระหว่างออฟไลน์ไม่ขวางการบันทึก; sync กลับมาเองเมื่อ refresh ได้
- [x] ไม่มีปุ่มออกจากระบบ (logout) ใน MVP (D-23) — ✓ `account-gate.test.tsx:83` · #92 `9f39656`
- [x] ข้อความทั้งหมดเป็นภาษาไทย (D-20) — ✓ ข้อความหน้า login/กลุ่มใน `src/i18n/messages.ts` ตรวจใน `account-gate.test.tsx` + ภาพ `docs/ux/screenshots/ui-v2/account/01`–`07` · #92 `9f39656`

### คำตอบเจ้าของ 2026-11-30 — Android หลัง V1

เจ้าของตอบ `answers/E01-q-phone-install` saved_at 2026-11-30T23:15:39.147Z คำต่อคำ: "ก · (แนะนำ) ใช้แบบเว็บที่ติดตั้งบนหน้าจอ ทีมขอให้เครื่องเก็บข้อมูลถาวรและเตือนเมื่อมีข้อมูลค้างส่งนาน แล้วค่อยทำแอป Android หลัง V1 — ใช้ได้เร็วที่สุด"

ผล: ส่วน Android ของสตอรี่นี้ (login บนแอป Android, `google.native.ts`) ย้ายไปหลัง V1 พร้อม E01-S06 · สำหรับ V1 สตอรี่นี้เหลือส่วนเว็บ (รวมเว็บที่ติดตั้งบนหน้าจอ) · คำถาม `E02-q-android-login-done` ที่ส่งไปแล้วจึงตอบแล้วโดยผลนี้ (ลีดตัดสินว่าจะปิดคำถามนั้นไหม)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E02-q-android-login-done` 2026-12-01T04:43:34.216Z: "ข · ปิดงานเว็บก่อน ส่วน Android ไปทำพร้อมงานแอป Android"
  → ปิดงานเว็บก่อน · เข้าสู่ระบบบน Android ไปทำพร้อมงานแอป Android (หลัง V1) — AC "login ได้ทั้งเว็บและ Android" นับเฉพาะเว็บใน V1

## Offline / sync behavior

- ต้องมีเน็ตเฉพาะ login ครั้งแรก; หลังจากนั้นทำงานออฟไลน์ได้ทั้งหมด (ACC-6)
- ไม่มีข้อมูลก่อน login: event ทุกตัวมี `actor.userId` จริงตั้งแต่ตัวแรก
- session ต้องคงอยู่หลัง force-close (ไม่ใช่ memory-only)

## Test plan

- [x] Vitest: โมเดลผู้ใช้ — ผูกตัวตนที่สองเข้าผู้ใช้เดิมไม่สร้างผู้ใช้ใหม่ — ✓ `src/core/user.test.ts:24`, `:32` · #92
- [x] jest-expo: หน้าจอ login, สถานะ login แล้ว/ยัง, ยังไม่ login → บันทึกไม่ได้, ครั้งแรกออฟไลน์ → ข้อความต้องต่อเน็ต, เปิดแอปออฟไลน์หลัง login — ✓ `src/v2/account/account-gate.test.tsx` · #92
- [ ] Auth emulator + Playwright: login (provider จำลอง) → offline → reload → ยังเข้าได้

## ต้องให้เจ้าของทำ/อนุมัติ

- เปิด Google provider ในโปรเจกต์ (Auth ใช้ร่วม dev/prod, D-34); สร้าง OAuth client (เว็บ + Android SHA-1); เพิ่ม authorized domains รวมโดเมน preview channel
- อนุมัติ dependency สำหรับ Google sign-in บน Android และ auth persistence บน RN (gate + ผลตรวจ)

## คำถามเจ้าของ

- ต้อง login ก่อนใช้งานครั้งแรกไหม หรือบันทึกก่อน login ได้
- ผูก LINE ผ่าน Firebase custom token (ACC-1) ตัดสินตอนนี้ไหม
- มีปุ่มออกจากระบบ (logout) ใน MVP ไหม

**คำตอบเจ้าของ (2026-10-03):**
- ต้อง login ก่อนใช้งานครั้งแรก (ครั้งแรกต้องมีเน็ต); ยังไม่ login บันทึกข้อมูลไม่ได้
- ผูก LINE ผ่าน custom token → เลื่อนไป ตัดสินตอนทำ LINE; ตอนนี้แค่เก็บ `userId` แยกจากตัวตน login (มีใน AC แล้ว)
- ไม่มีปุ่มออกจากระบบใน MVP

## Verification

## Dev notes

## Code review

- ไม่มีรีวิวบน GitHub ที่ระบุ session ผู้รีวิวและ commit ที่รีวิว · สิ่งที่มี: งานเว็บของ story นี้ทำใน #92 (`9f39656`) และรีวิวอิสระ 2 agent (2026-10-11) บันทึกไว้ใน `e02-v2-login-groups.md` ส่วน Code review · บน #92 มีแค่สรุปของผู้เขียน https://github.com/goonjs/mon-farm/pull/92#issuecomment-6107946125 (ไม่ระบุ session ผู้รีวิว) · #67 (รุ่น v1) ปิดไม่ merge

## QA notes
