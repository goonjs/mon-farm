/**
 * Farm master data on the event log (E03-S01): people and buyers.
 *
 * Replaces S16's device-only people table. Every write is an event under
 * `MASTER_SCOPE` in the one `EventStore`, so it is durable the same way a
 * basket is and sits in the same outbox for E01-S09 to sync (SYNC-4). Reads
 * fold the log with `projectMaster` — nothing is stored twice.
 *
 * Unsuffixed and platform-free: it takes its `EventStore` and device clock
 * as arguments, so Vitest drives it over `MemoryStore` and the app binds it
 * to the platform store in `people.web.ts` / `people.native.ts`.
 */

import {
  MASTER_SCOPE,
  activeProperty,
  blankStartAllowed,
  filterPeople,
  projectMaster,
  validatePerson,
  type BuyerRecord,
  type MasterState,
  type PeopleFilter,
  type PersonRecord,
  type PropertyRecord,
  shareFromAllowed,
  validDupWindow,
  validMaxInstallments,
  validPairKg,
  type StarterRow,
  todayIso,
  planStarterPoints,
  pointNameTaken,
  type PointRecord,
  type FarmZoneRecord,
  zoneNameTaken,
  validateProperty,
} from '../core/master';
import { assignFromAllowed, lastClosedSaleDayAtPoint, lastClosedSaleDayForTapper } from '../core/point-closed';
import { projectSale } from '../core/project';
import { statusCountsAsClosed } from '../core/sale-status';
import type { BuiltinRole, Crop, Gps, MasterPayload, NumberingMode, PersonId, SaleEvent, ScaleType, ZeroCheckMode } from '../core/types';
import { uuidv7 } from '../lib/id';
import type { DeviceClock } from './device-clock';
import { sessionGroupId, sessionUserId } from './session';
import type { EventStore } from './store';

export type Person = PersonRecord;
export type Buyer = BuyerRecord;

export interface PersonPatch {
  readonly name?: string;
  readonly roles?: readonly BuiltinRole[];
  readonly otherRoles?: readonly string[];
}

/** What a person picker needs; `MasterStore` is the one implementation. */
export interface PeopleStore {
  /** Active people, alphabetical in Thai, optionally holding `role`. */
  list(filter?: PeopleFilter): Promise<Person[]>;
  /** Including deleted — old records still resolve a name. */
  get(id: PersonId): Promise<Person | null>;
  create(name: string, roles: readonly BuiltinRole[], otherRoles?: readonly string[]): Promise<Person>;
  rename(id: PersonId, name: string): Promise<void>;
  edit(id: PersonId, patch: PersonPatch): Promise<void>;
  /** Soft delete (D-27): "ลบ — กู้คืนได้". */
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
}

export type Property = PropertyRecord;

export interface PropertyDraft {
  readonly name: string;
  readonly crop: Crop;
  readonly plantedYearBe?: number | null;
  readonly gps?: Gps | null;
}

export class InvalidInputError extends Error {}

/** A point name already used in that farm (D-65 Q10). */
export class DuplicatePointNameError extends InvalidInputError {}

export type Point = PointRecord;
export type FarmZone = FarmZoneRecord;

/** A share may not start on or before the tapper's latest closed sale (D-63, D-74 F17). */
export class ShareTooEarlyError extends InvalidInputError {
  constructor(readonly lastClosedSaleDay: string) {
    super(`A share must start after ${lastClosedSaleDay}.`);
  }
}

/**
 * A tapper change may not start on or before the point's latest closed sale
 * (E03-S05; owner answer E03-q-backdate-closed-sale, 2026-12-01).
 */
export class AssignTooEarlyError extends InvalidInputError {
  constructor(readonly lastClosedSaleDay: string) {
    super(`A tapper change at this point must start after ${lastClosedSaleDay}.`);
  }
}

export class PersonInvalidError extends Error {
  constructor(readonly fields: readonly ('name' | 'roles')[]) {
    super(`Person is missing: ${fields.join(', ')}`);
  }
}

export class MasterStore implements PeopleStore {
  constructor(
    private readonly events: EventStore,
    private readonly clock: DeviceClock,
  ) {}

  async state(): Promise<MasterState> {
    return projectMaster(await this.events.load(MASTER_SCOPE));
  }

  async list(filter: PeopleFilter = 'all'): Promise<Person[]> {
    return filterPeople((await this.state()).people, filter);
  }

  async get(id: PersonId): Promise<Person | null> {
    return (await this.state()).people.find((p) => p.id === id) ?? null;
  }

  async create(name: string, roles: readonly BuiltinRole[], otherRoles: readonly string[] = []): Promise<Person> {
    const draft = { name: name.trim(), roles: [...roles], otherRoles: clean(otherRoles) };
    const invalid = validatePerson(draft);
    if (invalid.length) throw new PersonInvalidError(invalid);
    const personId = uuidv7();
    await this.write({ t: 'person_added', personId, ...draft });
    return (await this.get(personId))!;
  }

  async rename(id: PersonId, name: string): Promise<void> {
    await this.edit(id, { name });
  }

  async edit(id: PersonId, patch: PersonPatch): Promise<void> {
    const cur = await this.get(id);
    if (!cur) return;
    const next = {
      name: patch.name?.trim() ?? cur.name,
      roles: patch.roles ? [...patch.roles] : [...cur.roles],
      otherRoles: patch.otherRoles ? clean(patch.otherRoles) : [...cur.otherRoles],
    };
    const invalid = validatePerson(next);
    if (invalid.length) throw new PersonInvalidError(invalid);
    const changed = next.name !== cur.name || !sameList(next.roles, cur.roles) || !sameList(next.otherRoles, cur.otherRoles);
    if (!changed) return;
    // Only the fields that changed go in the patch, so a concurrent edit of a
    // different field on another phone can merge (D-30) once E01-S11 lands.
    await this.write({
      t: 'person_edited',
      personId: id,
      ...(next.name !== cur.name ? { name: next.name } : {}),
      ...(!sameList(next.roles, cur.roles) ? { roles: next.roles } : {}),
      ...(!sameList(next.otherRoles, cur.otherRoles) ? { otherRoles: next.otherRoles } : {}),
    });
  }

  async addBuyer(name: string): Promise<Buyer> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A buyer needs a name.');
    const buyerId = uuidv7();
    await this.write({ t: 'buyer_added', buyerId, name: trimmed });
    return (await this.state()).buyers.find((b) => b.id === buyerId)!;
  }

  /** Refuses a blank name; writes nothing for a buyer never added or a name that did not change. */
  async renameBuyer(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A buyer needs a name.');
    const cur = (await this.state()).buyers.find((b) => b.id === id);
    if (!cur || cur.name === trimmed) return;
    await this.write({ t: 'buyer_edited', buyerId: id, name: trimmed });
  }

  /**
   * The buyer the newest started sale picked from this list, or null when it
   * typed a name instead (MD-6). Pair with `defaultBuyer`, which also drops a
   * buyer deleted since.
   */
  async latestBuyerId(): Promise<string | null> {
    for (const id of await this.events.listSales()) {
      const sale = projectSale(await this.events.load(id), id);
      if (sale.parties && !sale.deleted) return sale.parties.buyerId ?? null;
    }
    return null;
  }

  async addProperty(draft: PropertyDraft): Promise<Property> {
    if (validateProperty(draft).length) throw new InvalidInputError('A property needs a name and a crop.');
    const propertyId = uuidv7();
    await this.write({
      t: 'property_added',
      propertyId,
      name: draft.name.trim(),
      crop: draft.crop,
      ...(draft.plantedYearBe ? { plantedYearBe: draft.plantedYearBe } : {}),
      ...(draft.gps ? { gps: draft.gps } : {}),
    });
    return (await this.state()).properties.find((p) => p.id === propertyId)!;
  }

  /** `null` sets an optional field back to Unknown; `undefined` leaves it. */
  async editProperty(id: string, patch: Partial<PropertyDraft>): Promise<void> {
    const cur = (await this.state()).properties.find((p) => p.id === id);
    if (!cur) return;
    const name = patch.name?.trim() ?? cur.name;
    if (validateProperty({ name, crop: patch.crop ?? cur.crop }).length) {
      throw new InvalidInputError('A property needs a name and a crop.');
    }
    const cleared = [
      ...(patch.plantedYearBe === null && cur.plantedYearBe !== null ? (['plantedYearBe'] as const) : []),
      ...(patch.gps === null && cur.gps !== null ? (['gps'] as const) : []),
    ];
    await this.write({
      t: 'property_edited',
      propertyId: id,
      ...(name !== cur.name ? { name } : {}),
      ...(patch.crop && patch.crop !== cur.crop ? { crop: patch.crop } : {}),
      ...(patch.plantedYearBe && patch.plantedYearBe !== cur.plantedYearBe ? { plantedYearBe: patch.plantedYearBe } : {}),
      ...(patch.gps && JSON.stringify(patch.gps) !== JSON.stringify(cur.gps) ? { gps: patch.gps } : {}),
      ...(cleared.length ? { cleared } : {}),
    });
  }

  /** Appends a dated area entry; never overwrites an earlier one (MD-1). */
  async recordArea(propertyId: string, centiRai: number, effective: string): Promise<void> {
    if (!Number.isInteger(centiRai) || centiRai <= 0) throw new InvalidInputError('Area must be a number above 0.');
    await this.write({ t: 'area_recorded', propertyId, entryId: uuidv7(), centiRai, effective });
  }

  async addPoint(propertyId: string, name: string): Promise<Point> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A point needs a name.');
    const state = await this.state();
    // No orphan points: the farm must exist and not be deleted.
    if (!activeProperty(state, propertyId)) throw new InvalidInputError('A point needs a farm that exists.');
    if (pointNameTaken(state, propertyId, trimmed)) throw new DuplicatePointNameError(trimmed);
    const pointId = uuidv7();
    await this.write({ t: 'point_added', pointId, propertyId, name: trimmed });
    return (await this.state()).points.find((p) => p.id === pointId)!;
  }

  async renamePoint(pointId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A point needs a name.');
    const state = await this.state();
    const cur = state.points.find((p) => p.id === pointId);
    if (!cur || cur.name === trimmed) return;
    if (pointNameTaken(state, cur.propertyId, trimmed, pointId)) throw new DuplicatePointNameError(trimmed);
    await this.write({ t: 'point_renamed', pointId, name: trimmed });
  }

  /** A zone inside a farm (D-43), effective from an ISO day. Minimal E03-S04 for E11-S10. */
  async addZone(propertyId: string, name: string, effective: string): Promise<FarmZone> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A zone needs a name.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) throw new InvalidInputError('A zone needs the day it takes effect.');
    const state = await this.state();
    if (!activeProperty(state, propertyId)) throw new InvalidInputError('A zone needs a farm that exists.');
    if (zoneNameTaken(state, propertyId, trimmed)) throw new InvalidInputError(`Zone name already used: ${trimmed}`);
    const zoneId = uuidv7();
    await this.write({ t: 'farm_zone_added', zoneId, propertyId, name: trimmed, effective });
    return (await this.state()).zones.find((z) => z.id === zoneId)!;
  }

  async renameZone(zoneId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new InvalidInputError('A zone needs a name.');
    const state = await this.state();
    const cur = state.zones.find((z) => z.id === zoneId);
    if (!cur || cur.name === trimmed) return;
    if (zoneNameTaken(state, cur.propertyId, trimmed, zoneId)) throw new InvalidInputError(`Zone name already used: ${trimmed}`);
    await this.write({ t: 'farm_zone_renamed', zoneId, name: trimmed });
  }

  /**
   * The point's tapper from `from` (ISO day), or with no start date; the
   * previous tapper ends the day before (D-63). Returns the change's id —
   * a planned change is cancelled by `remove(id)` before it starts.
   */
  async assignTapper(pointId: string, tapperId: string, from: string | null): Promise<string> {
    if (!from && !blankStartAllowed(await this.state(), pointId)) {
      throw new InvalidInputError('A change to an assigned point needs a start day.');
    }
    await this.refuseOverClosedSale(pointId, from);
    const assignmentId = uuidv7();
    await this.write({ t: 'tapper_assigned', assignmentId, pointId, tapperId, ...(from ? { from } : {}) });
    return assignmentId;
  }

  /** The tapper leaves with no replacement: no tapper from `from`. */
  async endTapper(pointId: string, from: string): Promise<string> {
    await this.refuseOverClosedSale(pointId, from);
    const assignmentId = uuidv7();
    await this.write({ t: 'tapper_unassigned', assignmentId, pointId, from });
    return assignmentId;
  }

  /** The day of the latest closed sale that weighed at `pointId`, or null (E03-S05). */
  async lastClosedSaleDayAtPoint(pointId: string): Promise<string | null> {
    const sales = [];
    for (const id of await this.events.listSales()) {
      const events = await this.events.load(id);
      sales.push({ events, state: projectSale(events, id) });
    }
    return lastClosedSaleDayAtPoint(sales, pointId);
  }

  private async refuseOverClosedSale(pointId: string, from: string | null): Promise<void> {
    const last = await this.lastClosedSaleDayAtPoint(pointId);
    if (last && !assignFromAllowed(from, last)) throw new AssignTooEarlyError(last);
  }

  /**
   * The day of the latest closed sale this tapper took part in, or null: a
   * closed point sale in which they owned a weighed point on the sale day
   * (E03-S06; owner answer E03-q-share-backdate-gap, 2026-12-02), or an older
   * pile sale whose zone contract names them (removed with zone contracts).
   */
  async lastClosedSaleDay(tapperId: string): Promise<string | null> {
    const master = await this.state();
    const sales = [];
    let latest: string | null = null;
    for (const id of await this.events.listSales()) {
      const events = await this.events.load(id);
      const sale = projectSale(events, id);
      sales.push({ events, state: sale });
      // Completed or closed counts; a Cancelled sale never does (E04-S11).
      if (sale.deleted || !statusCountsAsClosed(sale) || sale.startedTs === null) continue;
      if (!sale.zones.some((z) => z.contract?.personId === tapperId)) continue;
      const day = sale.day ?? todayIso(sale.startedTs);
      if (!latest || day > latest) latest = day;
    }
    const atPoints = lastClosedSaleDayForTapper(sales, master, tapperId);
    return atPoints && (!latest || atPoints > latest) ? atPoints : latest;
  }


  /** The tapper's whole-number % of gross from `from` on (E03-S06, MD-8). */
  async setShare(tapperId: string, tapperPct: number, from: string): Promise<void> {
    if (!Number.isInteger(tapperPct) || tapperPct < 0 || tapperPct > 100) {
      throw new InvalidInputError('A share is a whole percent from 0 to 100.');
    }
    const last = await this.lastClosedSaleDay(tapperId);
    if (last && !shareFromAllowed(from, last)) throw new ShareTooEarlyError(last);
    await this.write({ t: 'share_set', shareId: uuidv7(), tapperId, tapperPct, from });
  }

  /** Group-wide sale settings (E03-S07): only the fields given change. */
  async updateSettings(patch: {
    scaleType?: ScaleType;
    numbering?: NumberingMode;
    zeroCheck?: ZeroCheckMode;
    dupWindowS?: number;
    maxInstallments?: number;
  }): Promise<void> {
    if (patch.dupWindowS !== undefined && !validDupWindow(patch.dupWindowS)) {
      throw new InvalidInputError('The duplicate window is 7 to 10 seconds.');
    }
    if (patch.maxInstallments !== undefined && !validMaxInstallments(patch.maxInstallments)) {
      throw new InvalidInputError('The most instalments is 2 to 12.');
    }
    await this.write({ t: 'settings_set', ...patch });
  }

  /** A net + basket pair in whole kg (whole-kg scale, D-66), stored in grams. */
  async addPair(netKg: number, basketKg: number): Promise<string> {
    if (!validPairKg(netKg, basketKg)) throw new InvalidInputError('Weights are whole kg; net above 0.');
    const pairId = uuidv7();
    await this.write({ t: 'basket_pair_added', pairId, netG: netKg * 1000, basketG: basketKg * 1000 });
    return pairId;
  }

  async setDefaultPair(pairId: string): Promise<void> {
    await this.write({ t: 'basket_pair_default', pairId });
  }

  /** The generic wizard (D-73): all points or none; each comes back with its tapper. */
  async createStarterPoints(rows: readonly StarterRow[]): Promise<(Point & { tapperId: string })[]> {
    const plan = planStarterPoints(await this.state(), rows);
    if (!plan.ok) throw new InvalidInputError('Every point needs a name, unique within its farm.');
    const made: { pointId: string; tapperId: string }[] = [];
    for (const p of plan.points) {
      const pointId = uuidv7();
      await this.write({ t: 'point_added', pointId, propertyId: p.propertyId, name: p.name });
      // The helper's assignments carry no start date (D-63).
      await this.write({ t: 'tapper_assigned', assignmentId: uuidv7(), pointId, tapperId: p.tapperId });
      made.push({ pointId, tapperId: p.tapperId });
    }
    const points = (await this.state()).points;
    return made.map((m) => ({ ...points.find((p) => p.id === m.pointId)!, tapperId: m.tapperId }));
  }

  async remove(id: string): Promise<void> {
    await this.append((base) => ({ ...base, kind: 'delete', targetId: id }));
  }

  async restore(id: string): Promise<void> {
    await this.append((base) => ({ ...base, kind: 'restore', targetId: id }));
  }

  private write(payload: MasterPayload): Promise<void> {
    return this.append((base) => ({ ...base, kind: 'master', payload }));
  }

  private async append(make: (base: Omit<SaleEvent, 'kind'>) => SaleEvent): Promise<void> {
    const deviceId = await this.clock.load();
    const log = await this.events.load(MASTER_SCOPE);
    await this.events.append(
      make({
        id: uuidv7(),
        groupId: sessionGroupId(),
        saleId: MASTER_SCOPE,
        seq: log.reduce((max, e) => Math.max(max, e.seq), 0) + 1,
        deviceSeq: this.clock.take(),
        ts: Date.now(),
        mono: Math.round(typeof performance !== 'undefined' ? performance.now() : Date.now()),
        actor: { userId: sessionUserId(), deviceId },
        source: 'app',
      } as Omit<SaleEvent, 'kind'>),
    );
  }
}

function clean(list: readonly string[]): string[] {
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))];
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
