import { moneyGated } from '../../v2/money/money-gate';
import { SalesScreen } from '../../v2/sale/sales-screen';

/** /v2/reports — รายงานการขายย้อนหลัง (E05-S06): shows amounts, so it is gated like the money pages. */
export default moneyGated(SalesScreen);
