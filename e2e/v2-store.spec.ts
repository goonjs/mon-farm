import { expect, test, type Page } from './test';

import { evidence, seedMaster } from './fixtures';
import { E2E_USER } from './session';
import { FIXTURE_GROUP_ID } from '../src/core/fixtures';
import type { MasterPayload } from '../src/core/types';

/**
 * The web event store on the v2 screens (E01-S03, E01-S02 AC6), ported from
 * the v1 web-store and legacy-log specs: IndexedDB `mon-farm-v1`, one record
 * per event, nothing rewritten; a browser without IndexedDB still works and
 * says in Thai that nothing is kept; two tabs lose nothing; and a v0.4 log
 * left in localStorage is dropped once without taking the app down.
 */

test.beforeEach(() => test.skip(test.info().project.name !== 'phone-portrait', 'v2 screens are portrait-first'));

const on = (page: Page) => (id: string) => page.getByTestId(id).filter({ visible: true });

/** Farm master records in IndexedDB, split into seeded ones and ones this browser wrote. */
async function masterRecords(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ seeded: number; written: number; seqs: { indexed: number; body: number }[] }>((resolve, reject) => {
        const open = indexedDB.open('mon-farm-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction('events', 'readonly').objectStore('events').index('saleId').getAll('farm-master');
          req.onsuccess = () => {
            const rows = req.result as { deviceSeq: number; event: { kind: string; deviceSeq: number; actor: { deviceId: string } } }[];
            const mine = rows.filter((r) => r.event.actor.deviceId !== 'dev-seed');
            open.result.close();
            resolve({
              seeded: rows.length - mine.length,
              written: mine.filter((r) => r.event.kind === 'master').length,
              seqs: mine.map((r) => ({ indexed: r.deviceSeq, body: r.event.deviceSeq })),
            });
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

async function addPerson(page: Page, name: string) {
  const id = on(page);
  await page.goto('/v2/person/new');
  await id('person-name').fill(name);
  await id('role-worker').click();
  await id('person-save').click();
  // A cold open has nothing to pop, so saving lands on the people list.
  await expect(id('people-list')).toContainText(name);
}

test('a saved person is one IndexedDB record; 400 seeded records stay untouched and come back after a reload', async ({ page }) => {
  const seeded: MasterPayload[] = Array.from({ length: 400 }, (_, i) => ({
    t: 'person_added',
    personId: `seed-${i}`,
    name: `คนงาน ${i + 1}`,
    roles: ['worker'],
    otherRoles: [],
  }));
  await seedMaster(page, seeded);
  const id = on(page);
  await page.goto('/v2/farm');
  await expect(id('hub-people')).toContainText('400 คน');
  expect(await masterRecords(page)).toMatchObject({ seeded: 400, written: 0 });

  await addPerson(page, 'แดง');
  // One person → exactly one new record; the seeded 400 are still there, untouched.
  await expect.poll(async () => (await masterRecords(page)).written).toBe(1);
  expect((await masterRecords(page)).seeded).toBe(400);
  // Nothing of the event log is written to localStorage.
  const lsKeys = await page.evaluate(() => Object.keys(localStorage));
  expect(lsKeys.filter((k) => k.startsWith('mon-farm-v1:'))).toEqual([]);

  await page.goto('/v2/farm');
  await page.reload();
  await expect(id('hub-people')).toContainText('401 คน');
});

test('an IndexedDB that refuses to open, with localStorage blocked too, falls back to memory, with the warning on every screen', async ({ page }) => {
  await page.addInitScript(() => {
    // S28-AC14: localStorage is the next store, so block its writes as well (S28-Q7 = ข: memory, with the warning).
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'QuotaExceededError');
    };
    // Older Firefox private mode: indexedDB exists but open() errors.
    const real = window.indexedDB;
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      value: new Proxy(real, {
        get(target, prop) {
          if (prop !== 'open') return Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop);
          return () => {
            const req: Record<string, unknown> = { error: new DOMException('denied', 'InvalidStateError') };
            setTimeout(() => (req.onerror as (() => void) | undefined)?.(), 0);
            return req;
          };
        },
      }),
    });
  });
  await page.goto('/v2');
  await expect(page.getByTestId('storage-warning')).toBeVisible();
  await page.goto('/v2/farm');
  await expect(page.getByTestId('storage-warning')).toBeVisible();
});

// Owner q3 = ก (2026-11-08): a signed-in device whose account cannot be read (twice) is told so, with a
// retry — never the sign-in screen, which offline at the farm is a dead end. Retry reads again, no reload.
for (const size of ['m', 's'] as const) {
  test(`a signed-in device that cannot read its account: "อ่านข้อมูลในเครื่องไม่ได้", retry opens the app (${size})`, async ({ page }) => {
    await page.addInitScript((size) => {
      localStorage.setItem('mon-farm:text-size', size);
      const w = window as unknown as { __breakAccount?: boolean };
      w.__breakAccount = true;
      const real = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
        const names = ([] as string[]).concat(args[0] as string | string[]);
        if (w.__breakAccount && (names.includes('meta') || names.includes('memberships'))) throw new DOMException('disk I/O error', 'UnknownError');
        return real.apply(this, args);
      };
    }, size);
    await page.goto('/v2');
    await expect(page.getByTestId('account-unreadable')).toBeVisible();
    await expect(page.getByText('อ่านข้อมูลในเครื่องไม่ได้')).toBeVisible();
    await expect(page.getByTestId('signin')).toHaveCount(0);
    // The same broken reads leave the event store unable to say it is durable, which raises "ไม่ได้บันทึกถาวร
    // … ข้อมูลจะหาย": a real combination. Over this screen it would contradict "ไม่หาย", and nothing can be
    // entered here, so it waits for the app (lead review, 2026-11-08).
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);
    await evidence(page, `docs/ux/screenshots/e02-account-unreadable/unreadable-${size}.png`);
    await page.evaluate(() => ((window as unknown as { __breakAccount?: boolean }).__breakAccount = false));
    await page.getByTestId('account-unreadable-retry').click();
    await expect(page.getByTestId('sync-pill').first()).toBeVisible();
  });
}

test('without IndexedDB or localStorage the app warns in Thai that nothing is kept, from the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  // Nothing was ever signed in here (the session lives in IndexedDB), so the
  // first screen is the sign-in screen — with the warning above it (E02-S01).
  await expect(page.getByTestId('signin')).toBeVisible();
  const warning = page.getByTestId('storage-warning');
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('ไม่ได้บันทึก');
  await evidence(page, 'docs/ux/screenshots/ui-v2/farm/21-storage-warning.png');
});

// Since E01-S32 the account has a localStorage step too, so nothing here is memory-only.
test('without IndexedDB the events go to localStorage and are read back after a reload (S28-AC14)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await expect(page.getByTestId('signin')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mon-farm:event-store'))).not.toBeNull();
  const kept = await page.evaluate(() => localStorage.getItem('mon-farm:event-store'));
  expect(kept).not.toBeNull();
  const { deviceId } = (JSON.parse(kept!) as { device: { deviceId: string } }).device;
  await page.reload();
  await expect(page.getByTestId('signin')).toBeVisible();
  const again = JSON.parse((await page.evaluate(() => localStorage.getItem('mon-farm:event-store')))!) as { device: { deviceId: string } };
  // Same device after the reload: the store was read back from localStorage, not minted again in memory.
  expect(again.device.deviceId).toBe(deviceId);
});

test('two tabs saving in turn lose nothing (NFR-2)', async ({ context, page }) => {
  const errors: string[] = [];
  const second = await context.newPage();
  for (const p of [page, second]) p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  for (let i = 0; i < 3; i++) {
    await addPerson(page, `แท็บหนึ่ง ${i + 1}`);
    await addPerson(second, `แท็บสอง ${i + 1}`);
  }
  await expect.poll(async () => (await masterRecords(page)).written).toBe(6);
  // One id, one body: each record's indexed deviceSeq is the one inside the
  // stored event (what the outbox will push), and no number repeats.
  const { seqs } = await masterRecords(page);
  expect(seqs.every((s) => s.indexed === s.body)).toBe(true);
  expect(new Set(seqs.map((s) => s.body)).size).toBe(seqs.length);
  expect(errors.filter((e) => e.includes('could not be stored') || e.includes('IntegrityError'))).toEqual([]);

  await page.goto('/v2/farm');
  await expect(on(page)('hub-people')).toContainText('6 คน');
});

test('a browser holding a v0.4 log opens normally and drops the old sale keys once', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    // The v0.4 shape: per-sale arrays keyed by (saleId, seq), actor a name.
    localStorage.setItem(
      'mon-farm:events:old-sale',
      JSON.stringify([{ saleId: 'old-sale', seq: 1, ts: 1, mono: 1, actor: 'somchai', kind: 'sys', payload: { t: 'sale_started' } }]),
    );
    localStorage.setItem('mon-farm:sales', JSON.stringify(['old-sale']));
    localStorage.setItem('mon-farm:synced', '[]');
    // What E01-S02 wrote on dev builds before IndexedDB.
    localStorage.setItem('mon-farm-v1:meta', '{}');
    localStorage.setItem('mon-farm:locale', 'th');
    localStorage.setItem('mon-farm:people', '[]');
    localStorage.setItem('mon-farm:farm-profile', '{"zones":[]}');
    localStorage.setItem('mon-farm:speech-on', 'true');
  });

  const id = on(page);
  await page.goto('/');
  await expect(id('v2-home')).toBeVisible();
  await page.goto('/v2/people');
  await expect(id('people')).toContainText('ยังไม่มีคนในรายการนี้');
  await page.reload();
  await expect(id('people')).toContainText('ยังไม่มีคนในรายการนี้');

  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys.filter((k) => k.startsWith('mon-farm:events:'))).toEqual([]);
  expect(keys).not.toContain('mon-farm:sales');
  expect(keys).not.toContain('mon-farm:synced');
  // The chosen language is a device setting (E01-S19): kept, not cleared as legacy.
  expect(keys).toContain('mon-farm:locale');
  // Unread since E03-S01 but kept: clearing them cannot be undone.
  expect(keys).toContain('mon-farm:people');
  expect(keys).toContain('mon-farm:farm-profile');
  expect(keys).toContain('mon-farm:speech-on');
  expect(keys.filter((k) => k.startsWith('mon-farm-v1:'))).toEqual([]);
});

/**
 * E01-S32 (answers/s32-ac 2026-11-30): a browser with no IndexedDB keeps the account in localStorage
 * (`mon-farm:account`), so a device that signed in stays in its group across reloads and shows no
 * "not saved" warning. Signing in with Google itself needs a real account (owner checks it); here the
 * device has signed in before: its account is already in localStorage. Pictures: mockup C, D, E.
 */
test.describe('E01-S32: sign-in kept in localStorage when IndexedDB cannot open', () => {
  const SHOTS = 'docs/ux/screenshots/e01-s32/build';
  const noIdbSignedIn = (page: Page) =>
    page.addInitScript(
      ({ user, groupId }) => {
        Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
        if (!localStorage.getItem('mon-farm:account')) {
          localStorage.setItem(
            'mon-farm:account',
            JSON.stringify({ session: user, memberships: { [groupId]: { groupId, userId: user.userId, name: 'สวนทดสอบ', role: 'owner' } }, pendingOps: {} }),
          );
        }
      },
      { user: E2E_USER, groupId: FIXTURE_GROUP_ID },
    );

  test('opens in the group with no warning, and stays signed in across a reload (LS-1, LS-2, LS-3; mockup C, D)', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await noIdbSignedIn(page);
    await page.goto('/v2');
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await expect(page.getByTestId('signin')).toHaveCount(0);
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);
    await evidence(page, `${SHOTS}/c-home-no-warning.png`);
    // The web build has no offline page cache: the net is back for the page load only, then off.
    await page.reload();
    await context.setOffline(true);
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await expect(page.getByTestId('signin')).toHaveCount(0);
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);
    // The events went to localStorage too (S28-AC14): both stores are kept, so nothing warns.
    expect(await page.evaluate(() => localStorage.getItem('mon-farm:event-store'))).not.toBeNull();
    await evidence(page, `${SHOTS}/d-home-after-reload-offline.png`);
  });

  test('localStorage blocked as well: memory and the warning, as before (LS-4; mockup E)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
      Storage.prototype.setItem = () => {
        throw new DOMException('blocked', 'QuotaExceededError');
      };
    });
    await page.goto('/');
    await expect(page.getByTestId('signin')).toBeVisible();
    await expect(page.getByTestId('storage-warning')).toBeVisible();
    await evidence(page, `${SHOTS}/e-no-storage.png`);
  });
});
