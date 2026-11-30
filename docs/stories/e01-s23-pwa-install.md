# Story E01-S23: ติดตั้งเว็บแอปบนโทรศัพท์ และเปิดได้ตอนไม่มีเน็ต (PWA)

Status: Review (ข) ต้องเจ้าของตรวจบนเครื่อง: ติดตั้งจริงบน Android (Chrome) ตามเช็กลิสต์ 3 ข้อใน QA notes — ยืนยัน PW-1 ส่วน "ขึ้น 'ติดตั้งแอป' ได้" · รีวิวอิสระผ่านบน head ที่ merge (`8f79f68`, review 5912613350) · CI เขียวบน `8f79f68` · เดิม: Review (code merged #195, f75b6b6, 2026-11-16; missing: ติดตั้งจริงบน Android ตามเช็กลิสต์ใน QA notes (เจ้าของ)) — เดิม: (งานข้อ 6 ที่ลีดจัด 2026-11-16 คู่กับ E01-S06 · คำเจ้าของสำหรับงานนี้ ลีดบันทึกใน agreement จากแชตของเจ้าของ)
Weight: 0.63
เงื่อนไขไปขั้นถัดไป: เจ้าของติดตั้งจริงบน Android (Chrome) ตามเช็กลิสต์ 3 ข้อใน QA notes แล้วบอกผล → Done · ใคร: เจ้าของ · รอ: เจ้าของ (ตรวจเอกสาร 2026-11-27: โค้ด เทสต์ รีวิว ครบ · CI หลัง merge บน `f75b6b6` เขียว (verify, e2e))

## Context

- Epic: `docs/epics/e01-foundation-sync.md` (offline-first: ใช้ได้เต็มที่ตอนไม่มีเน็ต)
- คู่กับ E01-S06 (APK Android) · เว็บเก็บข้อมูลในเครื่องอยู่แล้ว (localStorage) แต่ตัวแอปเองยังต้องโหลดจากเน็ต
- ไอคอน: ภาพ "กรีดยาง" ตัวเดียวกับ favicon ค่าเริ่มต้น (E03-S10)

## Description

ตอนนี้เว็บแอปเพิ่มไปหน้าจอโฮมแบบแอปไม่ได้ และถ้าปิดเบราว์เซอร์แล้วเปิดใหม่ตอนไม่มีเน็ต หน้าแอปไม่ขึ้น ทั้งที่ข้อมูลอยู่ในเครื่อง สตอรี่นี้ทำให้ติดตั้งได้ (manifest + ไอคอน) และเปิดได้ตอนออฟไลน์ (service worker แคชไฟล์ของแอป) โดยไม่ลง package ใหม่

## Acceptance criteria

- [~] **PW-1** มี web app manifest: ชื่อ mon-farm · เปิดที่หน้าแรก `/v2` · แสดงแบบแอป (standalone) แนวตั้ง · ไอคอน 192 และ 512 px (ภาพกรีดยาง พื้นขาว) · Chrome บน Android ขึ้น "ติดตั้งแอป" ได้ — ตรวจ 2026-11-28: manifest, ไอคอน และการเปิดซ้ำตอนออฟไลน์ผ่านเทสต์ (`e2e/pwa.spec.ts`, jest manifest) แต่ "Chrome บน Android ขึ้น 'ติดตั้งแอป' ได้" ยืนยันได้จากการติดตั้งจริงบน Android เท่านั้น (ดู Verification)
- [x] **PW-2** เปิดแอปครั้งหนึ่งตอนมีเน็ตแล้ว ปิด แล้วเปิดใหม่ตอนไม่มีเน็ต หน้าแรกขึ้นพร้อมข้อมูลในเครื่อง
- [x] **PW-3** มีเน็ตเมื่อไหร่ได้เวอร์ชันใหม่ล่าสุดเสมอ (ไม่ค้างเวอร์ชันเก่าจากแคช)
- [x] **PW-4** ไม่ลง package ใหม่ · ไม่แตะข้อมูลหรือ event

## Offline / sync behavior

- service worker: หน้าเว็บโหลดจากเน็ตก่อน ไม่ได้ค่อยใช้แคช (ได้ของใหม่เสมอเมื่อออนไลน์) · ไฟล์ `/_expo/static/` ชื่อมี hash ใช้แคชก่อน · ข้อมูลและการซิงก์ไม่เปลี่ยน

## Test plan

_เขียนเทสต์ก่อน (ล้มก่อน) แล้วค่อยแก้_

- [x] UI (jest): manifest มีค่าตาม PW-1 · ไฟล์ไอคอนมีจริงและขนาดถูก
- [x] unit (vitest `src/lib/sw.test.ts`): worker กับ cache/fetch ปลอม — เปิดที่ `/v2/` · ไม่เก็บ response ที่ถูก redirect · ออฟไลน์หน้าใหม่ได้หน้าแรก · ไม่ลบไฟล์ build · เครื่องเต็มยังโหลดหน้าได้ · URL เสียไม่ทำพัง · ไม่แตะ `/__/` · สัญญาณอ่อนเกิน 30 วินาทีเปิดสำเนาที่เก็บ หน้าที่ไม่เคยเก็บรอเน็ต
- [x] e2e: หน้ามี `link[rel=manifest]` · service worker ควบคุมหน้า · ตัดเน็ตแล้วโหลดใหม่ หน้าแรกยังขึ้น

## Verification

- [x] Sandbox run performed: 2026-11-16 build:web + Playwright ทุก project (exit 0) · `e2e/pwa.spec.ts` ซ้ำ 3 รอบ × 2 project ผ่าน: manifest โหลดได้ · service worker ควบคุมหน้า · แคชมี bundle · ตัดเน็ตแล้วโหลดใหม่ หน้าแรกขึ้น
- [x] ตรวจเอกสาร 2026-11-27 (worktree บน dev `a18db4e` หลัง `npm ci`): vitest 1559/1559 · jest 98 suites 1324/1324 · `build:web` + Playwright phone-portrait 157 ผ่าน 5 ข้าม (ชุด emulator) 0 ล้ม · vitest รวม `src/lib/sw.test.ts` · `npx playwright test e2e/pwa.spec.ts` (รันใน project phone-landscape และ phone-landscape-floor) 2/2 ผ่าน: "the web app is installable and opens again offline (E01-S23 PW-1, PW-2)"
- [ ] ติดตั้งจริงบน Android (เจ้าของ ตามเช็กลิสต์ใน QA notes) — PW-1 ส่วน "Chrome บน Android ขึ้น 'ติดตั้งแอป' ได้" ยืนยันได้จากข้อนี้เท่านั้น

## Code review

- Reviewer: session_01LA7pk9zEojEBdFmaCbh2qw (PR #195 review 5912332923 บน 4111155)
- Reviewer รอบ 5 (head ที่ merge): session เดิม https://github.com/goonjs/mon-farm/pull/195#pullrequestreview-5912613350 บน `8f79f68` — "no blocking findings" · F1 (เลิกลบไฟล์ build), F2 (บันทึกแคชพลาดไม่กระทบคำตอบเน็ต) ตรวจแล้วผ่าน · ระบุว่า PR นี้ critical (มี `.github/workflows/android-apk.yml`) · ผู้เขียน commit ใน PR คือ session_01LA7pk8HcGnUAkzhw8CoLRq (บันทึก M1 2026-11-30)
- Reviewer รอบ 4: session เดิม review 5912534285 (ff18e97 ต้องแก้ F1, F2)
- Findings (รอบ 4): F1 การลบแบบอ่านหน้าที่เก็บไว้ ถ้าอ่านไม่ได้ก็ลบ bundle ของหน้านั้น (ลบผิดแบบ B2) · F2 บันทึกแคชไม่สำเร็จ (เครื่องเต็ม) ทำให้หน้าที่เน็ตตอบแล้วกลายเป็นหน้าออฟไลน์/error
- Resolution (รอบ 4): F1 เลิกลบไฟล์ build ทั้งหมด ตามที่ลีดกำหนดไว้ถ้าทาง (a) เปราะ · F2 บันทึกแคชพลาดไม่กระทบคำตอบจากเน็ต
- Reviewer รอบ 2–3: session เดิม review 5912434134 (fa71a33 ผ่าน) และ 5912470719 (195161a ต้องแก้ B2)
- Findings: B2 (รอบ 3) หลังมี build ใหม่ เปิดหน้าลึกแล้ว bundle เก่าถูกลบ ทั้งที่หน้าแรกที่เก็บไว้จาก build เก่ายังอ้างถึง → เปิดจากไอคอนตอนออฟไลน์ค้างที่ splash · N3-a คำตอบเน็ตที่มาช้าอาจไม่ได้เก็บ เพราะ worker ถูกหยุดก่อน
- Findings (รอบ 1): B1 Firebase Hosting พา `/v2` ไป `/v2/` แต่ worker เก็บ `/v2` ที่ถูก redirect ไว้ → เปิดจากไอคอนตอนออฟไลน์ไม่ขึ้น · N1 bundle เก่าสะสมในแคช · N2 ควรไม่แตะ `/__/` · N3 ไม่มีเวลารอเน็ตสูงสุด · N4 URL เสียทำให้ทั้งรายการหลุด · N5 architecture ยังไม่เขียน · N6 ช่องในสตอรี่ และคำเจ้าของที่ยกต้องเป็นของเจ้าของเอง
- Resolution: B2 แก้ (ตอนแรกลบเฉพาะ bundle ที่ไม่มีหน้าใดอ้าง — รอบ 4 เปลี่ยนเป็นไม่ลบเลย) · N3-a แก้ (`waitUntil` รอเก็บคำตอบเน็ต) · W1–W3 (workflow) ไม่ทำ ไม่บล็อก
- Resolution (รอบ 1): B1 แก้ (`/v2/` ทุกที่ + ไม่เก็บ/ไม่ตอบด้วย response ที่ถูก redirect) · N1, N2, N4 แก้ · N5 เพิ่มหัวข้อใน `docs/architecture.md` · N3 ทำ: หน้าเว็บรอเน็ตไม่เกิน 30 วินาทีแล้วเปิดสำเนาที่เก็บไว้ (เดิม 3.5 · เจ้าของ 2026-11-16 "แต่เป็นซัก 30 วินาทีได้ไหม") · N6 ช่องนี้ · คำเจ้าของของงานนี้ ลีดเป็นคนบันทึก agreement

## Dev notes

- ไม่มี package ใหม่: `public/manifest.webmanifest`, `public/sw.js` (เขียนเอง), ไอคอน `public/icons/icon-{192,512}.png` เรนเดอร์จาก `design/icons/farmmate/farmwork.tapping.svg` ด้วย Chromium ที่มีอยู่ (พื้นขาว ขอบ 20% ให้อยู่ในวง maskable) · `expo export` คัดลอก `public/` ไปที่ราก `dist/`
- ลงทะเบียนใน `src/app/+html.tsx` · ครั้งแรกที่เปิด ไฟล์ bundle/ฟอนต์โหลดก่อนที่ worker จะคุมหน้า หน้าจึงส่งรายการไฟล์ที่โหลดแล้วให้ worker เก็บ (ไม่งั้นเปิดออฟไลน์ครั้งแรกจะค้างที่ splash)
- `firebase.json` ไม่ต้องแก้: เบราว์เซอร์เช็ก `sw.js` ใหม่โดยไม่ใช้ HTTP cache อยู่แล้ว

## QA notes

**เช็กลิสต์เจ้าของ (Android, Chrome)** หลัง merge และ deploy dev
1. เปิดเว็บ dev ใน Chrome → เมนู ⋮ → **ติดตั้งแอป** (หรือ "เพิ่มไปยังหน้าจอหลัก") → ไอคอนกรีดยางขึ้นบนหน้าจอโฮม
2. เปิดจากไอคอน 1 ครั้งตอนมีเน็ต แล้วปิดแอป
3. เปิดโหมดเครื่องบิน → เปิดจากไอคอนอีกครั้ง → หน้าแรกขึ้น ข้อมูลอยู่ครบ
