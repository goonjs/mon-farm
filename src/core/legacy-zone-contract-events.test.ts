/**
 * E03-S06: `zone_contract_set` / `zone_contract_cleared` are removed (owner
 * answer E03-q-zone-contract-legacy, 2026-12-02: "ข · ถอดหมด — ผมรู้ว่าไม่มี
 * การขายแบบกองเก่าที่ใช้สัญญาต่อโซนในข้อมูลจริง (ถ้ามีจะคิดใหม่ตามค่าตั้งต้น)").
 * A log that still holds them must load, fold and settle without throwing, to
 * the same figures as the same log without them: an old pile sale falls back to
 * the sale's default split. The events stay in the log (append-only); the
 * reader just skips what it does not know.
 *
 * The payloads are written by hand: the code that used to build them is gone.
 */
import { describe, expect, it } from 'vitest';

import { workedExampleLog } from './fixtures';
import { projectSale } from './project';
import { isMoneyChange } from './sale-status';
import { settle } from './settle';
import type { SysPayload } from './types';

const old = (p: object) => p as unknown as SysPayload;

describe('a log still holding zone_contract_set / zone_contract_cleared (E03-S06)', () => {
  const plain = workedExampleLog().build();
  const b = workedExampleLog();
  b.sys(old({ t: 'zone_contract_set', zoneId: 'zA', personId: 'person-prayuth', workerName: 'ประยุทธ', ownerPct: 70 }));
  b.sys(old({ t: 'zone_contract_set', zoneId: 'zB', personId: 'person-manop', workerName: 'มานพ', ownerPct: 40 }));
  b.sys(old({ t: 'zone_contract_cleared', zoneId: 'zB' }));
  const withOld = b.build();

  it('keeps the events in the log and folds without throwing', () => {
    expect(withOld.length).toBe(plain.length + 3);
    expect(() => projectSale(withOld)).not.toThrow();
    expect(projectSale(withOld).zones.map((z) => z.id)).toEqual(['zA', 'zB']);
  });

  it('settles on the sale default split, the same figures as without them', () => {
    const s = settle(withOld, projectSale(withOld));
    expect(s).toEqual(settle(plain, projectSale(plain)));
    expect(s.perZone.map((z) => z.ownerPct)).toEqual([50, 50]);
    expect(s.ownerSatang).toBe(14_936_725); // ฿ 149,367.25, the worked example at 50/50
  });

  it('is not a money change any more', () => {
    expect(isMoneyChange({ kind: 'sys', payload: { t: 'zone_contract_set' } })).toBe(false);
    expect(isMoneyChange({ kind: 'sys', payload: { t: 'zone_contract_cleared' } })).toBe(false);
  });
});
