/**
 * Native binding of the people store: `MasterStore` over the expo-sqlite
 * event store. S16's `people` table in `mon-farm.db` is no longer read
 * (owner 2026-10-03: start fresh). The file also holds S27's farm profile
 * (unread since E03-S03) and the old finance log, so it is left alone here.
 */

import { MasterStore } from './master-store';
import { deviceClock } from './record';
import { store } from './store';

export const peopleStore = new MasterStore(store, deviceClock);
