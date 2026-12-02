import { AidScreen } from '../../v2/money/aid-screen';
import { moneyGated } from '../../v2/money/money-gate';

/** /v2/aid — ช่วยเหลือคนงาน รวมต่อคน (E11-S05 AID-4, mockup pC2); ?worker= opens one worker's items. */
export default moneyGated(AidScreen);
