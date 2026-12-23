Epic เก็บที่นี่ ไฟล์ละ 1 epic แตกมาจาก `docs/prd.md` ใช้
`docs/templates/epic-template.md` เป็นแม่แบบ

## Epic ของ PRD v1.0 (2026-10-03) — แบบสั้น เจ้าของแก้ได้ตรงๆ

ลำดับที่เจ้าของจัด (2026-10-03, D-55; ปรับ D-62/D-64/D-65): **E03 (S01, S02, S03, S05, S06 — S04 โซนเลื่อนออก D-64) · E11-S01/S02/S03 (S03 เพิ่ม D-62) · E06-S03/S04 (หนี้ทุกประเภท D-54; E06-S05 ยกเลิก D-65)** + flow การขาย E04/E05 ที่ยืนยันใน mockup แล้วยังเป็น priority (ข้อมูลหลักสร้างก่อนเพราะ flow ต้องใช้); ตอนนี้เน้น mockup ให้เสร็จเพื่อเข้าใจ flow · epic อื่นคงร่างเดิม (E01/E02 เป็นฐาน)

| Epic | โมดูล |
|---|---|
| [E01 ฐานระบบ — sync, backend, CI](e01-foundation-sync.md) | SYNC, NFR |
| [E02 การเข้าใช้ & กลุ่มฟาร์ม](e02-access-farm-groups.md) | ACC |
| [E03 ข้อมูลหลัก](e03-master-data.md) | MD |
| [E04 การชั่งขาย](e04-sale-weighing.md) | SALE |
| [E05 กระทบยอด & สรุปเงิน](e05-reconciliation-settlement.md) | SET |
| [E06 บัญชีปุ๋ย](e06-fertilizer.md) | FERT |
| [E07 งานในสวน](e07-field-operations.md) | OPS |
| [E08 งาน & การแจ้งเตือน](e08-tasks-notifications.md) | TASK |
| [E09 เอกสารคนงาน](e09-worker-documents.md) | DOC |
| [E10 สต็อก](e10-inventory.md) | INV |
| [E11 การเงินสวน](e11-finance.md) | FIN |
| [E12 สภาพอากาศ](e12-weather.md) | WX |
| [E13 หน้าแรก & การวิเคราะห์](e13-dashboard-analytics.md) | ANA |
| [E14 AI ช่วยวิเคราะห์](e14-ai-assistance.md) | AI |
| [E15 เตรียมขาย](e15-sale-preparation.md) | — (D-50, D-91) |
| [E16 การดูแลสวน](e16-garden-care.md) | FERT, INV, OPS (D-89) |
| [E17 เชื่อมแอปรายรับรายจ่าย (JotWai, INT-2)](e17-jotwai-integration.md) | INT-2 |

## ลำดับ milestone ถึง V1.0

เจ้าของตกลง "เริ่มโค้ดตามลำดับ M3→M7" (2026-12-01) ตารางคัดมาจาก dashboard
`board/focus` ฉบับ 2026-12-01 (M1, M2, M8 มาจากตารางนั้น ไม่ได้อยู่ในคำพูดข้างบน) · ใช้ตารางนี้
แทนลำดับ 2026-10-03 ด้านบน · เป็นลำดับงาน ไม่ใช่สถานะ (สถานะดูที่ไฟล์สตอรี่)

| Milestone | งาน |
|---|---|
| M1 | กวาดของค้าง + ปิด E15 |
| M2 | ปิด E01: S28 · S31/S19 · S32 · S29 · S27 |
| M3 | E03 ข้อมูลหลัก + E11 การเงิน |
| M4 | E13 สรุปตามวัน/ช่วงเวลา (S08–S11) |
| M5 | E05 สรุปเงิน |
| M6 | E04 การชั่งขาย |
| M7 | E02 login/กลุ่มฟาร์ม |
| M8 | เว็บติดตั้งบนจอ E01-S23 = V1.0 |

## ประวัติ (PRD v0.4, ถูกแทนแล้ว)

- `epic-1-run-and-settle-one-sale.md`, `epic-2-second-field-round.md` — ลบออก
  แล้ว (เจ้าของยืนยัน 2026-10-03) ขอบเขตย้ายไปอยู่ E01, E03–E06 ดูฉบับเก่าได้ด้วย
  `git show b729e57:docs/epics/<ชื่อไฟล์>`
