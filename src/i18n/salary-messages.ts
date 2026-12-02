/**
 * E11-S04 strings (เงินเดือนผู้จัดการ). Thai is the source. Spread into `messages.ts`.
 * Keep keys under this file's prefix (`sal.`).
 */
export const th = {
  'sal.pay.title': 'เงินเดือน {month} · {name}',
  'sal.pay.amount': 'ยอด',
  'sal.pay.due': 'ครบกำหนด',
  'sal.pay.date': 'วันที่จ่าย',
  'sal.pay.cta': 'จ่ายแล้ว ฿ {amount}',
  'sal.pay.paidOn': 'จ่ายแล้ววันที่',
  'sal.pay.undo': 'ยกเลิกจ่ายแล้ว',
  'sal.pay.failed': 'บันทึกไม่ได้ ลองอีกครั้ง',
};

export const en: Partial<Record<keyof typeof th, string>> = {
  'sal.pay.title': 'Salary {month} · {name}',
  'sal.pay.amount': 'Amount',
  'sal.pay.due': 'Due',
  'sal.pay.date': 'Paid on',
  'sal.pay.cta': 'Paid ฿ {amount}',
  'sal.pay.paidOn': 'Paid on',
  'sal.pay.undo': 'Undo paid',
  'sal.pay.failed': 'Could not save. Try again.',
};
