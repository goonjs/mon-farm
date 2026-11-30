/**
 * The five pictures of the "วิธีใช้" page (E01-S29 TU-11): screenshots of the real build at 360 × 740 (1.5×),
 * made by `HELP_PICTURES=1` in e2e/v2-home.spec.ts. Bundled with the app (Metro bundles an asset only from a
 * literal require()), so on Android they are inside the installed app and need no network (TU-1).
 */
import type { ImageSourcePropType } from 'react-native';

export const HELP_PICTURES: readonly ImageSourcePropType[] = [
  require('../../assets/help/1-start.png'),
  require('../../assets/help/2-counter.png'),
  require('../../assets/help/3-short.png'),
  require('../../assets/help/4-undo.png'),
  require('../../assets/help/5-payment.png'),
];

/** Width over height of every picture (540 × 1110 px). */
export const HELP_PICTURE_RATIO = 540 / 1110;
