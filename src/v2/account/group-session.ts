/**
 * What a screen inside a group can ask of the account gate (E02-S04 PSL-2): the open group's name, how many groups
 * this user has on the device, and a way back to the picker. Outside a gate (a test of one screen) there is no
 * name, one group and nothing to switch.
 */

import { createContext, useContext } from 'react';

export interface GroupSession {
  readonly groupName: string | null;
  readonly groupCount: number;
  readonly switchGroup: () => void;
}

export const GroupSessionContext = createContext<GroupSession>({ groupName: null, groupCount: 1, switchGroup: () => undefined });
export const useGroupSession = () => useContext(GroupSessionContext);
