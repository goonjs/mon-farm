import { moneyGated } from '../../../../v2/money/money-gate';
import { SaleInfoScreen } from '../../../../v2/sale/sale-info-screen';

/** /v2/sale/<id>/info — ข้อมูลการขาย (E05-S06 SH-2). */
export default moneyGated(SaleInfoScreen);
