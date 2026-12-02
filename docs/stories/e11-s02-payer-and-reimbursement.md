# Story E11-S02: ผู้จ่ายจริงและเงินที่ต้องคืน

Status: Review · ผ่านรีวิวอิสระ (ผู้รีวิว 2 session_01LA7pk6wz3D6FDc6svEdFFN, dev a113a21, 2026-12-02: AC ครบ ไม่มีข้อผิด, ขาดเทสต์ 2 ข้อ → เติมใน `chore/e11-s02-e03-s07-tests`) · Done เมื่อ #253 (สองเครื่อง) เสร็จ · เดิม: Review (ก) ต้องรีวิวอิสระ: AC ครบมีโค้ด+เทสต์บน dev f7b42ac แต่ยังไม่มีรีวิวอิสระที่ระบุ session และ commit (ค้น #79/#55 แล้ว) · หลังรีวิว ยังเหลือ test plan "สองเครื่องไม่เกิดเงินที่ต้องคืนซ้ำ" รอ sync เงิน #253 · เดิม: Review (สร้างใน #79 `89ad883` 2026-10-10 · AC agreed by owner 2026-10-03 · คัดแยก 2026-11-30 ขาด: รีวิวอิสระเทียบ AC, ติ๊ก AC, ยอดค้างไม่ซ้ำหลัง sync (รอ #253))
Weight: 1.00 (0.53 + 0.47 จาก E11-S16 ที่ไปหลัง 1.0 · ลีด 10 2026-12-02)

## Context

- Epic: `docs/epics/e11-finance.md`
- PRD: FIN-1, FIN-3, FIN-4 · D-55, D-59, D-60, D-62, D-65
- ขึ้นกับ: E11-S01, E03-S01 (คน: ผู้จ่ายเงิน)
- ใช้ต่อโดย: E11-S03 (บันทึกการคืน), E06-S03 (เงินยืมที่ผู้ให้ไม่ใช่เงินสวน), E06-S04 (เสนอหักกลบตอนสรุปเงิน — D-60), E13-S01 (การ์ด "รายการที่ต้องจ่าย")

## คำอธิบาย

ระบุว่าใครจ่ายเงินจริงในแต่ละค่าใช้จ่าย ถ้าไม่ใช่เงินของสวน ระบบสร้างรายการ
"เงินที่ต้องคืน" ให้คนนั้นโดยอัตโนมัติ

## Acceptance criteria

- [x] ผู้จ่ายจริงเลือกจาก: **เงินสวน** · เจ้าของ · อาจารย์สมหวัง · น้องของเจ้าของ · คนงานกรีดยาง · เพิ่มได้ (FIN-3, D-62) — ✓ `PayerPicker` ใน `src/v2/money/expense-form-screen.tsx` (เงินสวน + คนในข้อมูลหลัก + "+ คนอื่น"); v2-expenses.test "a payer other than farm funds previews what the farm will owe back" on dev f7b42ac; #79
- [x] ผู้จ่ายเริ่มต้น = **ผู้จ่ายของค่าใช้จ่ายครั้งก่อน** (D-62) — ✓ ledger.test "default payer = the payer of this device’s previous expense" on dev f7b42ac
- [x] ผู้จ่าย = เงินสวน → **ไม่สร้าง** เงินที่ต้องคืน (D-62) — ✓ ledger.test "farm funds creates nothing owed" on dev f7b42ac
- [x] ผู้จ่ายที่ไม่ใช่เงินสวน และค่าใช้จ่ายมีวงจร **เกิดจริง** → สร้างเงินที่ต้องคืน: ต้องคืนใคร, ค่าใช้จ่ายที่เชื่อม, ยอดเดิม, ยอดคงเหลือ, วันที่, สถานะ (FIN-4); วงจร ผูกพันแล้ว/วางแผน **ยังไม่สร้าง** — สร้างเมื่อเลื่อนเป็นเกิดจริง — ✓ ledger.test "a person paying an actual expense is owed it back", "committed/planned with a payer: nothing yet; moving to actual creates it" on dev f7b42ac
- [x] ค่าใช้จ่ายสวนที่เจ้าของจ่าย = เงินที่ต้องคืนเจ้าของ ไม่ใช่รายจ่ายครัวเรือน (FIN-4) — ✓ ledger.test "a person paying an actual expense is owed it back"; debts.test owner-share `b2:owner` payer เจ้าของ → reimbursement on dev f7b42ac
- [x] เงินยืมของคนกรีดจากคนอื่นที่ไม่ใช่เงินสวน **ไม่สร้างเงินที่สวนต้องคืน** — หนี้อยู่ระหว่างคนกรีดกับผู้ให้ยืมโดยตรง (D-69) — ✓ debts.test "a loan from someone else is shown but never deductible, and creates nothing the farm owes (D-69)" on dev f7b42ac
- [x] หน้า "ค้างใคร" แสดงยอดคงเหลือรวมต่อคน และเจาะลงถึงค่าใช้จ่าย/รายการหนี้ต้นทางได้ (FIN-1, ANA-1) — ✓ ledger.test "owed-to page: remaining per person, drillable to the expenses"; v2-expenses.test "the owed page totals what is left per person" on dev f7b42ac
- [x] การ์ด "รายการที่ต้องจ่าย" บนหน้าแรกใช้ข้อมูล = เงินที่สวนต้องคืน (คงเหลือ > 0) + ค่าใช้จ่ายที่ผูกพันแล้ว (E11-S01) (D-65; ตัวการ์ดอยู่ E13-S01) — ✓ ledger.test ""to pay" card = remaining owed back + committed expenses" on dev f7b42ac
- [x] เปลี่ยนผู้จ่าย จำนวนเงิน หรือวงจร → เงินที่ต้องคืนปรับตาม พร้อมประวัติ (รวมเปลี่ยนเป็นเงินสวน → รายการเงินที่ต้องคืนถูกยกเลิก) — ✓ ledger.test "changing payer, amount, or switching to farm funds follows the expense", "deleting the expense cancels what was owed" on dev f7b42ac
- [x] เงินที่สวนต้องคืนคนกรีด แสดงให้ E06-S04 เสนอหักกลบตอนสรุปเงินได้ (D-60 — การหักกลบเป็นงานของ E06-S04) — ✓ netting-ledger.test "a netting payment counts only with its repayment"; closeout.test "debtPieces (CO-22, D-67, D-69)" on dev f7b42ac
- [x] ค่าใช้จ่ายส่วนเจ้าของที่สร้างจากหนี้ค่าปุ๋ย: **เลือกผู้จ่ายได้ ไม่บังคับ ใส่ทีหลังได้** (F7) (D-74) — ✓ `OWNER_SHARE_SUFFIX` (`src/core/finance/ledger.ts`) + debts.test `b2:owner` ผู้จ่ายว่างก่อน แล้วใส่ทีหลัง on dev f7b42ac
- [x] "+ คนอื่น" ใน "ใครจ่ายไปก่อน": ตอนพิมพ์ชื่อ ให้แตะเลือกด้วยว่าเป็นใคร (เจ้าของสวน ผู้จัดการ คนงาน …) — แตะเพิ่ม 1 ครั้ง (เจ้าของตอบ `E03-q-payer-people-list-2` = ข 2026-12-01 · ดู E03-S01) — ✓ 2026-12-01 ทำร่วมกับ E03-S01 (ดูข้อเดียวกันในไฟล์นั้น)

## คำตอบเจ้าของ 2026-12-01 (แดชบอร์ด `answers/…`)

- `E03-q-payer-people-list-2` 2026-12-01T13:33:08.862Z: "ข · ตอนพิมพ์ชื่อ ให้แตะเลือกด้วยว่าเป็นใคร (เจ้าของสวน ผู้จัดการ คนงาน …) — แตะเพิ่ม 1 ครั้ง"
  → AC ใหม่ท้ายรายการ AC · คนที่เพิ่มจากตรงนี้มีบทบาท จึงเห็นในกลุ่มคนของหน้า "คน" (E03-S01)

## Offline / sync

- สร้างเงินที่ต้องคืนในเครื่องจาก event ค่าใช้จ่าย (เป็น projection) → ใช้ได้ออฟไลน์ ไม่มีการสร้างซ้ำหลัง sync
- แก้ผู้จ่าย/จำนวนเงินซ้อนจากสองเครื่อง → Conflict ตาม E11-S01 (D-30)

## Test plan

- [x] Unit: ค่าใช้จ่าย → เงินที่ต้องคืน (เงินสวน = ไม่สร้าง, ผู้จ่ายแต่ละแบบ, ผูกพันแล้ว/วางแผน = ไม่สร้าง, เลื่อนเป็นเกิดจริง = สร้าง, เปลี่ยนผู้จ่าย, ลบค่าใช้จ่าย)
- [x] Unit: ผู้จ่ายเริ่มต้น = ครั้งก่อน
- [x] Unit: เงินยืมคนกรีดจากคนอื่น → ไม่มีเงินที่สวนต้องคืน (D-69)
- [x] Unit: ยอดการ์ด "รายการที่ต้องจ่าย" = คงเหลือที่ต้องคืน + ผูกพันแล้ว
- [ ] Offline: บันทึกสองเครื่องแล้ว sync — ไม่เกิดเงินที่ต้องคืนซ้ำ

## คำถามเจ้าของ

- มี "เงินของสวน" (บัญชี/เงินสดของสวน) เป็นผู้จ่ายแยกต่างหากไหม? ถ้าไม่มี ทุกค่าใช้จ่ายจะเป็นเงินที่ต้องคืนใครสักคน

**คำตอบเจ้าของ (2026-10-03) (D-62, D-59, D-65):**
- **มี "เงินสวน" เป็นผู้จ่าย** (ไม่สร้างเงินที่ต้องคืน); ผู้จ่ายเริ่มต้น = คนเดิมครั้งก่อน
- เงินยืมของคนกรีด บันทึกผู้ให้; ผู้ให้ไม่ใช่เงินสวน → สวนต้องคืนผู้นั้น
- การ์ด "รายการที่ต้องจ่าย" = เงินที่สวนต้องคืน + ค่าใช้จ่ายที่ผูกพันแล้ว

**คำถามค้าง:**
- ✅ (เจ้าของตอบ 2026-10-03) ค่าใช้จ่ายที่ผูกพันแล้ว (สั่งแล้ว ยังไม่จ่าย) ใส่ผู้จ่ายไว้ล่วงหน้าได้ไหม หรือเลือกผู้จ่ายตอนเลื่อนเป็นเกิดจริง (story นี้ร่างไว้: ใส่ได้ แต่สร้างเงินที่ต้องคืนเมื่อเป็นเกิดจริงเท่านั้น) → **ใส่ผู้จ่ายล่วงหน้าได้** แต่เงินที่ต้องคืนเกิดเมื่อเป็น "เกิดจริง" เท่านั้น

## Verification

## Dev notes

- 2026-12-02, dev team 9 (`chore/e11-s02-e03-s07-tests`): the two tests the independent review found missing, in `src/__tests__/v2-expense-payer-owed.test.tsx`. (1) A new expense starts on the payer of this device's last expense, marked เหมือนครั้งก่อน; another phone's later expense does not count. (2) An item on the owed page opens `/v2/expense/[id]`. Mutations each fail a test: ignoring the last payer, dropping the per-device filter in `defaultPayer`, and removing the owed item's link. Test plan units 1–4 ticked as lead 10 asked after the review; the offline two-phone line waits on #253.

## Code review

- ค้น GitHub 2026-11-30 (M1 sweep, REST): PR #79 (`0711dff`, merge `4ff8f8e`) และ #55 (ปิดไม่ merge) ไม่มี review, ไม่มีคอมเมนต์รีวิวในโค้ด มีแต่คอมเมนต์ preview ของ github-actions → **ยังไม่มีรีวิวอิสระที่นับได้** (AGENTS.md merge rule ข้อ 2)

## QA notes
