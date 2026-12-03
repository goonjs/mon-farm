# Story E01-S07: Firebase dev/prod (1 โปรเจกต์) + Hosting deploy + preview channel ต่อ PR

Status: Review (ข) ต้องเจ้าของตรวจ: Deploy Prod ยังไม่เคยรัน (0 run) จึงยังไม่เห็น AC2 ส่วน prod ("merge `main` เฉพาะเมื่อ deploy สำเร็จ") และ AC6 region asia-southeast3 + budget alert ต้องยืนยันในคอนโซล (เลื่อนตาม D-48) · AC3–AC5 ล้าสมัย รอลีดตัดสิน (หมายเหตุ M1) · เดิม: Review (merged #11 `59c995f` / #57 `adc79e8` · รีวิวอิสระในไฟล์ 2026-10-09 · คัดแยก 2026-11-30 ขาด: ติ๊ก AC ที่มีหลักฐาน · AC3 preview ทุก PR เปลี่ยนแล้วโดย E01-S17 รอบ 2 (label `preview`) และ E01-S18 (เว็บ preview เดียว) · AC4 เลื่อนตาม D-48 · owner deviations D-48/D-84) · M1 ตามกฎเจ้าของ 2026-11-30 (ผ่านลีด: ทดสอบด้วย script ให้มากที่สุด): คงให้เจ้าของ: Deploy Prod รันได้เฉพาะเจ้าของ (critical, AGENTS.md)
Weight: 0.63

## Context

- Epic: `docs/epics/e01-foundation-sync.md`
- PRD: NFR-5, NFR-6 · D-1, D-21, D-22, D-34
- Architecture: "Deployment / environments"; `docs/adr/0001-firebase-hosting.md` (amendment 2: 1 โปรเจกต์บน Blaze)
- ปรับตาม D-34 (2026-10-03)
- ขึ้นกับ: E01-S05

## คำอธิบาย

ต่อ `scripts/deploy.sh` เข้ากับ Firebase Hosting ในโปรเจกต์ Firebase เดียว (D-34): **dev** (site dev + preview ต่อ PR,
Firestore database `dev` + bucket ของ dev, ข้อมูลทดสอบ) และ **prod** (site prod, database `(default)` + bucket หลัก,
ข้อมูลจริง) ตาม ADR 0001

## Acceptance criteria

- [x] `scripts/deploy.sh dev|prod` deploy `dist/` ไป site ที่ถูกต้อง (`dev` หรือ `prod`) ในโปรเจกต์เดียว; ไม่มี credential → fail closed เหมือนเดิม — ✓ `scripts/deploy.sh` + `scripts/deploy.test.ts` บน dev f7b42ac (deploy dev/prod ไป target ของตัวเอง, ไม่มี `dist/`/credential/firebase error → exit ≠ 0, target แยก site ใน `.firebaserc`); `Deploy Dev` run 46387129810 สำเร็จ
- [ ] merge เข้า `dev` → deploy dev อัตโนมัติ; Deploy Prod เรียก `prod` และ merge `main` เฉพาะเมื่อ deploy สำเร็จ
  หมายเหตุ M1: ส่วน dev เห็นจริงแล้ว (`deploy-dev.yml` on push dev, run 46387129810) · ส่วน prod มีในโค้ด (`deploy-prod.yml`: `deploy.sh prod` ก่อนขั้น push `main`) แต่ Deploy Prod ยังไม่เคยรัน (0 run, 2026-11-30)
- [ ] ทุก PR ได้ preview channel `pr-<N>` บน site dev, `--expires 7d`, deploy ใหม่ต่ออายุ, ลบเมื่อปิด PR, ลิงก์ comment ใน PR (D-21)
  หมายเหตุ M1: ตั้งแต่ E01-S17 รอบ 2 (#103) preview ทำเฉพาะ PR ที่ติด label `preview` (`pr-extras.yml`) และ E01-S18 เพิ่มเว็บ preview เดียว (`mon-farm-preview`) · ส่วนที่เหลือเห็นจริง: comment ลิงก์ (#57, #195), `preview-cleanup.yml` run 46387131507 สำเร็จ
- [ ] build dev/preview ใช้ Firestore database `dev` และ bucket ของ dev เท่านั้น (เลื่อนตาม D-48 — ยังไม่อัปเกรดแผน ยังไม่มี `dev`) — มี test ยืนยันว่า bundle dev/preview อ้างถึงเฉพาะ database `dev` (NFR-5); preview build โดย CI ของ repo เท่านั้น (ความเสี่ยงที่เจ้าของรับแล้ว (2026-10-03): rules แยก build ไม่ได้ ดู D-34)
  หมายเหตุ M1: D-84 (2026-10-11) ให้ dev/preview/prod ใช้ database `(default)` ไปก่อน และพัก test "bundle อ้างเฉพาะ `dev`" — AC นี้ทำไม่ได้จนกว่าจะตัดสินแยก prod/dev ใหม่
- [ ] preview รันหลัง e2e เขียวเท่านั้น และข้ามเมื่อแก้เอกสารล้วน (E01-S05)
  หมายเหตุ M1: ตั้งแต่ #103 job `preview` ใน `pr-extras.yml` ไม่รอ e2e (`needs: build` เท่านั้น — รีวิว S17 รอบ 2 ขอให้ preview ไม่ถูกซ่อนเมื่อ e2e แดง) และรันตาม label ไม่ใช่ตามชนิดไฟล์
- [ ] โปรเจกต์เดียวอยู่ asia-southeast3 (กรุงเทพฯ) (database `dev`, `(default)` และ bucket ทั้งสองด้วย) และมี budget alert ตัวเดียวครอบทั้ง dev/prod (D-1, D-34) — บันทึกยืนยันใน Dev notes **— เลื่อนตาม D-48: database `dev`/bucket/budget alert ทำไม่ได้จนกว่าจะอัปเกรดแผน; story ปิดไม่ได้จนกว่าจะสร้าง**

### คำตอบเจ้าของ 2026-11-30 — ที่เก็บข้อมูลทดสอบกับของจริง

เจ้าของตอบ `answers/E01-q-test-vs-real-data` saved_at 2026-11-30T23:19:43.472Z คำต่อคำ: "ข · ใช้ที่เก็บเดียวกันต่อไปใน V1 ทดสอบเฉพาะในกลุ่ม "ทดสอบ" แล้วค่อยแยกทีหลัง"

ผล: V1 ใช้ฐานข้อมูลเดียว (Firestore โปรเจกต์เดียวกัน dev/prod ตาม D-34) ไม่แยกที่เก็บก่อนใช้งานจริง · การทดสอบบนข้อมูลจริงทำเฉพาะในกลุ่มฟาร์มชื่อ "ทดสอบ" · แยกที่เก็บทีหลัง (หลัง V1)
- [ ] **FB-V1-1** เอกสารวิธีทดสอบ (`docs/process.md` ส่วนทดสอบบน dev ถ้าลีดเห็นควร — ไฟล์ critical ต้องให้เจ้าของ merge) หรือ README ของทีมระบุว่า ทดสอบกับข้อมูลจริงในกลุ่ม "ทดสอบ" เท่านั้น — เทสต์: ไม่มี (เอกสาร) ตรวจโดยรีวิว

### คำตอบเจ้าของ 2026-12-02 — วันเริ่มใช้จริง ฟาร์มใช้เว็บไหน

เจ้าของตอบ `answers/E01-q-release-address` saved_at 2026-12-02T12:33:31.477Z คำต่อคำ: "ก · (แนะนำ) ฟาร์มใช้เว็บจริง วันเริ่มใช้แต่ละเครื่องเปิดแอปเดิมจนขึ้น "ซิงก์แล้ว" ก่อน แล้วติดตั้งจากเว็บจริงและลบไอคอนเดิม — รุ่นที่ยังไม่ผ่านการตรวจไม่ถึงมือคนในสวน"

ผล: ฟาร์มใช้เว็บจริง (site `prod` = `mon-farm-prod` ใน `.firebaserc`) · เว็บทดสอบ (site `dev`) ได้รุ่นใหม่ทุกครั้งที่ merge เข้า `dev` (`deploy-dev.yml`) จึงไม่ใช่ที่ใช้ในสวน · Deploy Prod ยังไม่เคยรัน (`deploy-prod.yml` 0 run ตรวจ 2026-12-02) · ทั้งสองเว็บใช้แอปชื่อเดียวกัน (`public/manifest.webmanifest` name/short_name "mon-farm") และข้อมูลที่ยังไม่ส่งในเครื่องแยกตามเว็บ (ที่เก็บในเบราว์เซอร์แยกตามที่อยู่เว็บ)

AC ด้านล่าง **ตกลงแล้ว 2026-12-02 ตามร่าง ไม่แก้คำ** — เจ้าของตอบ `answers/E01-q-release-ac` saved_at 2026-12-02T14:18:37.922Z คำต่อคำ: "ก · (แนะนำ) ตกลง AC ตามร่าง เริ่มทำม็อกอัพแถบแล้วค่อยโค้ด" · ขั้นถัดไป: ม็อกอัพแถบ (REL-3) แล้วค่อยโค้ด · PR โค้ดของงานนี้เป็น critical (แตะ manifest/การ build และ deploy) เจ้าของกด merge เอง

เดิม: AC ด้านล่าง ร่าง — รอเจ้าของตรวจ AC (`E01-q-release-ac`) · ยังไม่ใช่ AC ที่ตกลง ห้ามเริ่มโค้ด · PR โค้ดของงานนี้เป็น critical (แตะ manifest/การ build และ deploy) เจ้าของกด merge เอง (ทุกข้อเดิมติดป้าย "(ร่าง)" ข้อความ AC เหมือนเดิมทุกคำ)

- [ ] **REL-1** (ตกลง 2026-12-02 · เดิม: ร่าง) เช็กลิสต์ย้ายเครื่องทีละเครื่อง เป็นภาษาไทยสั้น ๆ ที่เจ้าของทำตามได้เอง: (1) เปิดแอปเดิม (ไอคอนจากเว็บทดสอบ) ตอนมีเน็ต รอจนหัวจอขึ้น "ซิงก์แล้ว" (`sync.synced`) — ถ้าขึ้น "รอส่ง n" หรือผิดพลาด หยุด ไม่ย้าย (2) เปิดเว็บจริงใน Chrome → ติดตั้งแอป (3) เปิดแอปใหม่ เข้าสู่ระบบ Google บัญชีเดิม เลือกกลุ่มฟาร์ม รอ "ซิงก์แล้ว" และเห็นการขายล่าสุด (4) ลบไอคอนเดิม · เสร็จเครื่องหนึ่งก่อนค่อยทำเครื่องถัดไป — ที่อยู่: QA notes ของ E01-S23 (แทนขั้น "เปิดเว็บ dev") — ทีมเลือก (ลำดับขั้นจากคำตอบเจ้าของ)
- [ ] **REL-2** (ตกลง 2026-12-02 · เดิม: ร่าง) แอปจากเว็บทดสอบและเว็บ preview ชื่อและไอคอนต่างจากเว็บจริง: ชื่อ "mon-farm ทดสอบ" + ไอคอนมีแถบสีบอก "ทดสอบ" · เว็บจริงยังชื่อ "mon-farm" ไอคอนเดิม · ติดตั้งทั้งสองแล้วแยกออกบนหน้าจอโทรศัพท์ — ชื่อและแบบไอคอน: ทีมเลือก ให้เจ้าของตรวจ — เทสต์: ตรวจ manifest ของ build dev กับ prod ต่างกัน (ทีม dev ตั้งชื่อเทสต์)
- [ ] **REL-3** (ตกลง 2026-12-02 · เดิม: ร่าง) เว็บทดสอบและ preview มีแถบบางบนสุดทุกหน้า "เว็บทดสอบ — ไม่ใช่แอปที่ใช้ในสวน" · เว็บจริงไม่มีแถบนี้ · ไม่บังเนื้อหา ไม่ถูกตัดที่ 320 px — ต้องมี mockup ก่อนโค้ด (UI) — ข้อความ: ทีมเลือก ให้เจ้าของตรวจ
- [ ] **REL-4** (ตกลง 2026-12-02 · เดิม: ร่าง) Deploy Prod ครั้งแรกเจ้าของกดเอง (กฎเดิม: เจ้าของกดทุกครั้ง) ก่อนวันย้ายเครื่องแรก · หลังจากนั้นรุ่นที่ถึงสวนคือรุ่นที่เจ้าของกด Deploy Prod เท่านั้น
- หมายเหตุ: ข้อมูลที่ยังไม่ส่งในแอปเดิมไม่ย้ายตามมาเอง — REL-1 ขั้น (1) จึงต้อง "ซิงก์แล้ว" ก่อน ถ้าลบไอคอนเดิมก่อนซิงก์ ข้อมูลที่ยังไม่ส่งอาจหาย

## Offline / sync behavior

- N/A — hosting เท่านั้น (เว็บที่ deploy แล้วยังต้องใช้ออฟไลน์ได้ตาม E01-S03)

## Test plan

- [ ] test สคริปต์: env ไม่ถูกต้อง/ไม่มี secret → exit ≠ 0 โดยไม่ deploy
- [ ] test build config: build dev/preview ใช้ Firestore database `dev` และ bucket ของ dev (ไม่ใช่ `(default)` / bucket หลัก) — เลื่อนตาม D-48 — ยังไม่อัปเกรดแผน; **ระหว่างนี้ build dev/preview ต้องไม่ชี้ Firestore จริงเลย** (ไม่มี `dev` database ให้ชี้ และห้ามชี้ `(default)` ตาม NFR-5) ตอนนี้ยังไม่มีโค้ดแอปที่คุย Firestore จึงไม่มีอะไรต้องชี้
- [ ] รันจริง: เปิด PR → ได้ลิงก์ preview → ปิด PR → channel ถูกลบ

## ต้องให้เจ้าของทำ/อนุมัติ

- ~~สร้างโปรเจกต์ Firebase~~ เจ้าของสร้างแล้ว (1 โปรเจกต์, D-34); ยืนยัน Blaze + budget alert (เลื่อนตาม D-48), region asia-southeast3 (กรุงเทพฯ)
- สร้าง 2 site (`dev`, `prod`) — **ทำแล้ว**; Firestore database `dev` และ bucket ของ dev — **เลื่อนตาม D-48 จนกว่าจะอัปเกรดแผน**; เลือก 2 domain
- สร้าง deploy credential **1 ชุด** (โปรเจกต์เดียว) เก็บเป็น GitHub secret (agent สร้างให้ไม่ได้)
- อนุมัติใช้ `firebase-tools` ใน CI (gate dependency)
- อนุมัติ deploy จริงครั้งแรก (dev) และทุกครั้งที่ Deploy Prod รัน

## Verification

- ม็อกอัพ REL-2/REL-3 (2026-12-02, ทีม 14): `docs/ux/mockups/e01-s07-release-banner.html` — แถบเหลืองบนสุดเว็บทดสอบ/preview ทุกหน้า (A–C, 320 px ไม่ถูกตัด) · เว็บจริงไม่มีแถบ (D) · ไอคอน "mon-farm ทดสอบ" มีแถบ "ทดสอบ" (E) · REL-1/REL-4 ไม่มีหน้าจอ (กล่องข้อความท้ายหน้า) · ผ่าน `check:mockup` · ภาพ A–E และหน้าจริงก่อนทำ (dev 2260d14, 390 และ 320 px) ใน `docs/ux/screenshots/e01-s07/` · ขั้นถัดไป: เจ้าของตรวจข้อความแถบ ชื่อ และไอคอนบนแดชบอร์ด แล้วค่อยโค้ด (PR โค้ด critical)
- ม็อกอัพผ่าน (2026-12-03) — เจ้าของตอบ `answers/E01-q-rel-mockup` saved_at 2026-12-03T01:37:34.057Z คำต่อคำ: "ก · (แนะนำ) ใช้ได้ตามม็อกอัพ เริ่มเขียนโค้ดได้\n\nเปลี่ยนคำนิดเดียว เขียนแค่ว่า “preview version” พอ" · ม็อกอัพเปลี่ยนข้อความแถบเป็น "preview version" แล้ว (ภาพ p-a–p-c ใหม่, check:mockup ผ่าน) · ชื่อ "mon-farm ทดสอบ" (REL-2) คงเดิม
- REL-3 โค้ด (2026-12-03, ทีม 16, branch `feature/e01-s07-rel3-preview-banner`): `src/v2/preview-banner.tsx` เลือกตอนเปิดหน้าจากที่อยู่เว็บ — แสดงบน `mon-farm-dev` / `mon-farm-preview` (`.web.app`, `.firebaseapp.com`) และทุก preview channel `<site>--<channel>.web.app` · ไม่แสดงบนเว็บจริง `mon-farm-prod`, localhost, โดเมนอื่น และแอปบนเครื่อง (native) · ไม่แตะ build / env / deploy จึงไม่ critical · เทสต์: jest `src/v2/preview-banner.test.tsx` (17) · Playwright `e2e/v2-home.spec.ts` "E01-S07 REL-3 preview strip" (4: dev 390/320 อยู่บนสุดเต็มกว้าง ไม่ถูกตัด, preview channel หน้า "เครื่องนี้", เว็บจริงไม่มีแถบ) · ภาพหลังทำ `docs/ux/screenshots/e01-s07/after-*.png` · REL-2 (ชื่อ/ไอคอน, critical) เป็น PR แยกถัดไป

## Dev notes

### 2026-10-09 (overnight, team INFRA)

- มีอยู่แล้วก่อนรอบนี้: job `preview` ใน `ci.yml` (หลัง e2e เขียว, ข้ามเมื่อแก้เอกสารล้วน, `--expires 7d`
  ซึ่ง deploy ซ้ำจะต่ออายุเอง) และ auth แบบ keyless ชุดเดียวกับ `deploy-dev.yml`
- เพิ่ม: comment ลิงก์ preview ใน PR (comment เดียว push ใหม่แก้ comment เดิม — `scripts/preview-comment.mjs`)
  และ `preview-cleanup.yml` ลบ channel `pr-<N>` เมื่อปิด/merge PR ผ่าน `deploy.sh preview-delete`
  (channel ไม่มีอยู่ = สำเร็จ, ไม่ยอมแตะ channel `live`)
- รูปแบบ URL: `https://mon-farm-dev--pr-<N>-<hash>.web.app`
- ยังเปิด: AC database `dev`/bucket/budget alert (D-48); test "bundle อ้างเฉพาะ database `dev`" — ตอนนี้ไม่มีโค้ดแอปที่คุย
  Firestore จึงยังไม่มีอะไรให้ test; การลบ channel ตอนปิด PR ยังไม่ได้รันจริง (ต้องมีการปิด PR)

### Checklist เจ้าของ

ขั้นตอนตั้งค่า Firebase (โปรเจกต์เดียว, D-34) อยู่ที่ `docs/runbooks/firebase-setup.md`

## Code review

- 2026-10-09 independent review (separate agent, read-only): nothing blocking. Fixed: the PR could close while
  CI was deploying, bringing a deleted channel back → the job checks the PR is still open before deploying
  (3726d60); `head -1` after `gh --paginate` → `sed -n 1p`. Not fixed: the comment still shows the old link after
  the PR closes (the channel is gone anyway); a docs-only push does not update the SHA in the comment

## QA notes
