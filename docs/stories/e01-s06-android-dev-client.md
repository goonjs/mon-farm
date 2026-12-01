# Story E01-S06: รันบน Android จริงครั้งแรก (dev client)

Status: Deferred (หลัง 1.0 — เจ้าของตอบ `answers/E01-q-phone-install` saved_at 2026-11-30T23:15:39.147Z คำต่อคำ: "ก · (แนะนำ) ใช้แบบเว็บที่ติดตั้งบนหน้าจอ ทีมขอให้เครื่องเก็บข้อมูลถาวรและเตือนเมื่อมีข้อมูลค้างส่งนาน แล้วค่อยทำแอป Android หลัง V1 — ใช้ได้เร็วที่สุด") · เดิม: Ready (คัดแยก 2026-11-30: workflow APK merge แล้วใน #195 แต่ยังไม่เคยรัน · ยังไม่มีหลักฐานบนเครื่องจริง · AC บางข้อเขียนตาม flow v1 (HoldStage ถูกลบแล้ว) ต้องตรวจกับ v2)
Weight: 0 (หลัง 1.0 · เดิม 0.63 ย้ายไป E01-S23 ตามกฎ Weight ข้อ 4)

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- PRD: NFR-1 (Android ก่อน), NFR-2
- Architecture: "Open and undecided" ข้อ 1 (native ยังไม่เคยรัน); Direction — Risks carried
- ขึ้นกับ: E01-S02 (ทดสอบ store รูปแบบใหม่บนเครื่อง)

## คำอธิบาย

ความเสี่ยงอันดับหนึ่ง: แอปเคยรันแค่บนเบราว์เซอร์ สร้าง dev client (`expo-dev-client`, จำเป็นต่อ Google sign-in ใน E02)
แล้วรัน flow หลักบน Android จริง บันทึกสิ่งที่พบ

## คำตอบเจ้าของ 2026-11-30 (V1 = เว็บที่ติดตั้งบนหน้าจอ)

เจ้าของตอบ `answers/E01-q-phone-install` saved_at 2026-11-30T23:15:39.147Z คำต่อคำ: "ก · (แนะนำ) ใช้แบบเว็บที่ติดตั้งบนหน้าจอ ทีมขอให้เครื่องเก็บข้อมูลถาวรและเตือนเมื่อมีข้อมูลค้างส่งนาน แล้วค่อยทำแอป Android หลัง V1 — ใช้ได้เร็วที่สุด"

ผล: แอป Android (dev client / ไฟล์ติดตั้ง) ย้ายไปหลัง V1 · V1 ใช้เว็บที่ติดตั้งบนหน้าจอ (PWA, E01-S23) · AC ด้านล่างไม่แก้ ใช้เมื่อกลับมาทำหลัง V1

## Acceptance criteria

- [ ] build dev client Android ได้ และติดตั้งบนเครื่องจริง
- [ ] flow หลักทำงานบนเครื่อง: เริ่มการขาย → นับเข่ง (กดค้าง) → สรุปเงิน
- [ ] เข่งที่บันทึกรอดหลังล็อกจอ, force-close และเปิดใหม่ (expo-sqlite) (NFR-2)
- [ ] เสียงพูดไทยทำงานแบบออฟไลน์ (โหมดเครื่องบิน)
- [ ] ปัญหาที่พบ บันทึกใน `docs/architecture.md` และแก้ข้อ "Native has never been run"

## Offline / sync behavior

- ทดสอบทั้งหมดในโหมดเครื่องบิน; ไม่มี sync ใน story นี้

## Test plan

- [ ] jest-expo/Vitest เดิมผ่านครบ (ไม่มี regression)
- [ ] checklist รันบนเครื่องจริง + screenshot จากเครื่อง (golden path, force-close, เครื่องบิน)

## ต้องให้เจ้าของทำ/อนุมัติ

- ~~อนุมัติติดตั้ง `expo-dev-client`~~ อนุมัติแล้ว 2026-10-03 (D2) ภายใต้เกณฑ์ dependency ที่ตั้งไว้ (`CLAUDE.md` 2026-10-03: maintainer น่าเชื่อถือ และ audit ไม่เพิ่ม finding ระดับ high/critical ใหม่) — ยังต้องแสดงผลตรวจก่อนติดตั้ง; ถ้าผลตรวจไม่ผ่านเกณฑ์ กลับไปถามเจ้าของ
- ~~เลือกวิธี build~~ ตัดสินแล้ว 2026-10-03: GitHub Actions + Gradle (ADR 0003); ทางเลือกฟรีอื่นเก็บไว้ใน ADR เผื่อต้องลดค่าใช้จ่าย
- ~~สร้าง keystore สำหรับเซ็น APK และเก็บเป็น GitHub secret~~ ทำแล้ว 2026-10-03 — ตัดสินแล้ว 2026-10-03 (D1): **เจ้าของสร้างในเครื่องตัวเอง** แล้วเก็บเป็น GitHub secret (agent ไม่เห็นไฟล์ keystore/รหัส)
- ~~จัดหาเครื่อง Android สำหรับทดสอบ~~ ตัดสินแล้ว 2026-10-03 (D2): **ใช้เครื่อง Android ของเจ้าของ**

## Verification

## Dev notes

- ทางสร้าง APK: `docs/adr/0003-android-build-path.md` (Accepted 2026-10-03) — ทาง B: GitHub Actions + `expo prebuild` + Gradle `assembleRelease`
  APK แบบ release มี JS bundle ในตัว จึงทดสอบโหมดเครื่องบินได้ตรง ๆ
- package name `com.goonjs.monfarm` (`app.json`); keystore อยู่ใน GitHub Secrets แล้ว (2026-10-03)
- workflow `.github/workflows/android-apk.yml` (PR #195, 2026-11-16): สั่งรันเองเท่านั้น (Actions → Android APK → Run workflow) หลัง merge เข้า dev · `npm ci` → `expo prebuild --platform android` → Gradle `assembleRelease` เซ็นด้วย `-Pandroid.injected.signing.*` → ตรวจด้วย `apksigner` ว่าไม่ใช่ debug key → APK เป็น artifact เก็บ 7 วัน
- ชื่อ secret ที่ workflow ใช้ (ลีด 2026-11-16 ให้ใช้ชื่อนี้ เพราะยังไม่รู้ชื่อที่เจ้าของตั้งไว้ — ถ้าต่างกัน เจ้าของเพิ่ม/เปลี่ยนชื่อให้ตรง): `ANDROID_KEYSTORE_BASE64` (ไฟล์ keystore แบบ base64) · `ANDROID_KEYSTORE_PASSWORD` · `ANDROID_KEY_ALIAS` · `ANDROID_KEY_PASSWORD`
- ทดสอบในเครื่อง sandbox ได้แค่ `expo prebuild` (ผ่าน, ได้ `applicationId 'com.goonjs.monfarm'`) — ไม่มี Android SDK จึง build Gradle ไม่ได้ · build จริงครั้งแรกคือรันบน GitHub

### Checklist เจ้าของ (บนโทรศัพท์ Android จริง)

**ก. เตรียม (ครั้งเดียว)**

1. โทรศัพท์: **การตั้งค่า → ความปลอดภัย → ติดตั้งแอปที่ไม่รู้จัก** → อนุญาตให้ Chrome (ชื่อเมนูต่างกันตามยี่ห้อ)
2. เสียงพูดไทยแบบออฟไลน์: **การตั้งค่า → ระบบ → ภาษา → เอาต์พุตการอ่านออกเสียง (Text-to-speech)**
   → เครื่องมือของ Google → ⚙️ → **ติดตั้งข้อมูลเสียง** → **ไทย** → ดาวน์โหลด (ใช้ Wi-Fi)

**ข. ติดตั้ง**

1. เปิดลิงก์ APK (artifact จาก GitHub Actions) ที่ lead ส่งให้ บนโทรศัพท์ → **Download** → เปิดไฟล์ → **ติดตั้ง**
2. เปิดแอป mon-farm → จับภาพหน้าจอ (กดปุ่มเปิด/ปิด + ลดเสียงพร้อมกัน)

**ค. ทดสอบ (จับภาพหน้าจอทุกข้อ)**

1. เปิด **โหมดเครื่องบิน** (ปัดแถบด้านบนลง → ✈️) ตลอดการทดสอบ
2. เริ่มการขาย → กดค้างเพื่อนับเข่ง 3–5 เข่ง → เปิดหน้าสรุปเงิน ✔ ตัวเลขถูกต้อง
3. ระหว่างนับ: **ล็อกจอ** 10 วินาที → ปลดล็อก ✔ เข่งยังอยู่ครบ
4. **ปิดแอปแบบบังคับ**: ปุ่มสี่เหลี่ยม/ปัดขึ้นค้าง → ปัดแอปทิ้ง → เปิดใหม่ ✔ เข่งยังอยู่ครบ
5. เสียงพูดภาษาไทยดังตอนนับ ✔ (ทั้งที่อยู่ในโหมดเครื่องบิน)
6. ส่งภาพหน้าจอทั้งหมด + รุ่นโทรศัพท์ + เวอร์ชัน Android (**การตั้งค่า → เกี่ยวกับโทรศัพท์**) ให้ lead
   ข้อไหนไม่ผ่าน เขียนสั้น ๆ ว่าเห็นอะไร


## Code review

## QA notes

## คำถามเจ้าของ

**คำตอบเจ้าของ (2026-10-03):**
- D1 keystore → **เจ้าของสร้างในเครื่องตัวเอง และเก็บเป็น GitHub secret**
- D2 เครื่องทดสอบ → **เครื่อง Android ของเจ้าของ**; `expo-dev-client` **อนุมัติ** ภายใต้เกณฑ์ dependency ที่ตั้งไว้
