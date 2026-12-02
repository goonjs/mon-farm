import { moneyGated } from '../../v2/money/money-gate';
import { SalaryScreen } from '../../v2/money/salary-screen';

/** /v2/salary — เงินเดือนผู้จัดการ, set once (E11-S04 SAL-1, mockup pB1). */
export default moneyGated(SalaryScreen);
