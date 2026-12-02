/**
 * Small pieces the v2 money screens share (D-82: built from src/ui and theme
 * tokens only — never the old src/components).
 *
 * - ChoiceChip / ChoiceRow: the selectable pills of the v1.1.0 forms
 *   (category, payer); selected = action-tinted fill with an action border.
 * - stageCard: an expense card's treatment by stage — actual = tinted fill,
 *   committed = white with an action outline, planned = dashed — always with
 *   the stage word beside the amount (never shape or colour alone, NFR-4).
 * - UnknownPill (dashed "ไม่ทราบ", SYNC-12) and NotRecordedPill (grey
 *   "ไม่ได้บันทึก") — the two field-state labels of mockup screen 28.
 * - PayerPicker: farm funds first, then people; "+ คนอื่น" adds a person.
 *   `workersOnly` (E11-S05 AID-1): workers and tappers only, no farm funds,
 *   plain pick-one tiles (pC1).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';

import { formatDate } from '../../core/finance/money';
import { FARM_FUNDS, type Payer, type Stage } from '../../core/finance/types';
import { BUILTIN_ROLES } from '../../core/master';
import type { BuiltinRole } from '../../core/types';
import { useI18n, useT } from '../../i18n';
import { peopleStore } from '../../store/people';
import { useTheme, type Theme } from '../../theme';
import { AppText, Button, CHIP_MIN_WIDTH, Check, ChoiceTile, DateText, TextField, TileGrid } from '../../ui';

export function ChoiceChip({
  label,
  on,
  onPress,
  testID,
  dashed,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  testID?: string;
  dashed?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={{
        minHeight: t.target.min,
        // A short name ("นัด") is a ≥ 48 target at every text size (§12.10 #6), and 64 wide so it is not a circle (q1 = ค).
        minWidth: CHIP_MIN_WIDTH,
        // A long name wraps inside the chip instead of running past the row (review of PR 194).
        maxWidth: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: t.space.md,
        borderRadius: t.radius.pill,
        borderWidth: on ? t.border.thick : t.border.hair,
        borderStyle: dashed && !on ? 'dashed' : 'solid',
        borderColor: on ? t.color.action : t.color.ruleStrong,
        backgroundColor: on ? t.color.actionSunk : t.color.surfaceRaised,
      }}
    >
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.semibold, color: t.color.ink, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Pills fill the row before wrapping (D-74 F4). */
export function ChoiceRow({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>{children}</View>;
}

/** Label over a form section, with an optional soft hint ("ไม่บังคับ"). */
export function SectionLabel({ children, hint, required }: { children: ReactNode; hint?: string; required?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: t.space.xs }}>
      <AppText variant="label">{children}</AppText>
      {required ? <Text style={{ color: t.color.reject, fontWeight: t.font.weight.bold }}>*</Text> : null}
      {hint ? <AppText variant="caption">{hint}</AppText> : null}
    </View>
  );
}

export function stageCard(stage: Stage, t: Theme): ViewStyle {
  return {
    borderRadius: t.radius.lg,
    padding: t.space.md,
    borderWidth: stage === 'actual' ? 0 : stage === 'committed' ? t.border.thick : t.border.hair,
    borderStyle: stage === 'planned' ? 'dashed' : 'solid',
    borderColor: stage === 'committed' ? t.color.action : t.color.ruleStrong,
    backgroundColor: stage === 'actual' ? t.color.actionSunk : t.color.surfaceRaised,
  };
}

function Pill({ children, dashed, testID }: { children: ReactNode; dashed?: boolean; testID?: string }) {
  const t = useTheme();
  return (
    <View
      testID={testID}
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: t.space.sm,
        paddingVertical: 2,
        borderRadius: t.radius.pill,
        borderWidth: dashed ? t.border.hair : 0,
        borderStyle: 'dashed',
        borderColor: t.color.ruleStrong,
        backgroundColor: dashed ? t.color.surfaceRaised : t.color.surfaceSunk,
      }}
    >
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.caption, color: t.color.inkSoft }}>{children}</Text>
    </View>
  );
}

/** Nobody knows (SYNC-12): dashed. Never shown as 0. */
export function UnknownPill({ testID }: { testID?: string }) {
  const msg = useT();
  return (
    <Pill dashed testID={testID}>
      {msg('fin.row.unknown')}
    </Pill>
  );
}

/** Not filled in yet: grey ground. */
export function NotRecordedPill({ testID }: { testID?: string }) {
  const msg = useT();
  return <Pill testID={testID}>{msg('dataState.not-recorded')}</Pill>;
}

/** A recorded calendar day ("YYYY-MM-DD") in the app's era, dotted like every date (D-74 F14). */
export function Day({ iso, testID }: { iso: string; testID?: string }) {
  const { era } = useI18n();
  return <DateText testID={testID} value={formatDate(iso, era)} />;
}

const WORKER_ROLES: readonly BuiltinRole[] = ['worker', 'tapper'];

/**
 * Farm funds first, then people, then payers seen in the ledger; "+ คนอื่น"
 * adds a person to the shared people list and picks them. `allowNone`
 * offers "ใส่ทีหลัง" (F7).
 *
 * A typed name also asks "เป็นใคร": one tap on a role tile, the same roles as
 * the people form (no ผู้จ่าย), and บันทึก stays off until one is picked
 * (owner `E03-q-payer-people-list-2` 2026-12-01 = ข; mockup e03-s01-new-name-role
 * pN1–pN3). A caller that already knows the role (`role`, e.g. คนงาน for aid)
 * is not asked.
 */
/** The roles a new name can be given here: the people form's own (it hides ผู้จ่าย too). */
const PICK_ROLES = BUILTIN_ROLES.filter((r) => r !== 'payer');

export function PayerPicker({
  value,
  onChange,
  extra = [],
  allowNone,
  role,
  workersOnly,
  onlyRoles,
  testID = 'payer',
}: {
  value: Payer | null;
  onChange: (p: Payer | null) => void;
  extra?: readonly Payer[];
  allowNone?: boolean;
  /** The role a person added here gets, when the caller knows it; otherwise the user picks one. */
  role?: BuiltinRole;
  /** Who gets worker aid: workers and tappers only, never farm funds (E11-S05 AID-1). */
  workersOnly?: boolean;
  /** People with one of these roles only, never farm funds (E11-S04 SAL-1: managers). */
  onlyRoles?: readonly BuiltinRole[];
  testID?: string;
}) {
  const t = useTheme();
  const msg = useT();
  const [people, setPeople] = useState<Payer[]>([]);
  const filterRoles = onlyRoles ?? (workersOnly ? WORKER_ROLES : null);
  const rolesKey = filterRoles?.join(',') ?? '';
  const peopleOnly = filterRoles !== null;
  const kind = peopleOnly ? 'fill' : 'mark';
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<BuiltinRole | null>(null);
  const newRole = role ?? picked;

  useEffect(() => {
    peopleStore.list().then(
      (list) => setPeople(list.filter((p) => !rolesKey || p.roles.some((r) => rolesKey.split(',').includes(r))).map((p) => ({ id: p.id, name: p.name }))),
      () => setPeople([]),
    );
  }, [rolesKey]);

  const all: Payer[] = peopleOnly ? [...people] : [{ id: FARM_FUNDS, name: msg('fin.payer.farm') }, ...people];
  for (const p of extra) if (p.id !== FARM_FUNDS && !all.some((q) => q.id === p.id)) all.push(p);
  if (value && !all.some((q) => q.id === value.id)) all.push(value);

  const add = async () => {
    const n = name.trim();
    if (!n || !newRole) return;
    const person = await peopleStore.create(n, [newRole]);
    const p = { id: person.id, name: person.name };
    setPeople((list) => [...list, p]);
    setName('');
    setPicked(null);
    setAdding(false);
    onChange(p);
  };

  return (
    <View style={{ gap: t.space.sm }}>
      {/* Style I (E01-S25 CT-6): pick one, tapping another switches at once; "+ คนอื่น" is a dashed add tile. */}
      {/* pC1: short worker names sit three to a row. */}
      <TileGrid columns={peopleOnly ? 3 : 2}>
        {all.map((p) => (
          <ChoiceTile key={p.id} kind={kind} testID={`${testID}-${p.id}`} label={p.name} selected={value?.id === p.id} onPress={() => onChange(p)} />
        ))}
        {allowNone ? <ChoiceTile kind={kind} testID={`${testID}-none`} label={msg('fin.form.payerLater')} selected={value === null} onPress={() => onChange(null)} /> : null}
        {!adding ? <ChoiceTile dashed kind={kind} testID={`${testID}-add`} label={msg('fin.form.addPerson')} onPress={() => setAdding(true)} /> : null}
      </TileGrid>
      {adding ? (
        <View style={{ gap: t.space.sm }}>
          <TextField testID={`${testID}-name`} label={msg('fin.form.personPlaceholder')} value={name} onChangeText={setName} />
          {role ? null : (
            <>
              <View testID={`${testID}-role-label`}>
                <SectionLabel>{msg('fin.form.personRole')}</SectionLabel>
              </View>
              <TileGrid columns={2}>
                {PICK_ROLES.map((r) => (
                  <ChoiceTile key={r} kind="mark" testID={`${testID}-role-${r}`} label={msg(`role.${r}`)} selected={picked === r} onPress={() => setPicked(r)} />
                ))}
              </TileGrid>
            </>
          )}
          <Button testID={`${testID}-add-save`} disabled={!name.trim() || !newRole} onPress={() => void add()}>
            {msg('common.save')}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/**
 * A switch row ("มีส่วนลด"): title, one-line hint, and a drawn switch that
 * also says เปิด/ปิด in its accessible state (never colour alone).
 */
export function SwitchRow({ title, hint, on, onToggle, testID, icon }: { title: string; hint?: string; on: boolean; onToggle: () => void; testID: string; icon?: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={title}
      onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.target.comfortable, paddingHorizontal: t.space.md, paddingVertical: t.space.sm, borderRadius: t.radius.lg, borderWidth: t.border.hair, borderColor: t.color.ruleStrong, backgroundColor: t.color.surfaceRaised }}
    >
      {icon ?? null}
      <View style={{ flex: 1 }}>
        <AppText style={{ fontWeight: t.font.weight.bold }}>{title}</AppText>
        {hint ? <AppText variant="caption">{hint}</AppText> : null}
      </View>
      <View aria-hidden style={{ width: 52, height: 30, borderRadius: t.radius.pill, padding: 3, backgroundColor: on ? t.color.accept : t.color.ruleStrong, alignItems: on ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 24, height: 24, borderRadius: t.radius.pill, backgroundColor: t.color.surfaceRaised }} />
      </View>
    </Pressable>
  );
}

/** A big tick row for a multi-select list (≥ 60pt): box, title, one-line detail, ticked = tinted. */
export function TickCard({ title, detail, on, onPress, testID, aside }: { title: string; detail?: string; on: boolean; onPress: () => void; testID: string; aside?: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: 60, paddingHorizontal: t.space.md, paddingVertical: t.space.sm, borderRadius: t.radius.lg, borderWidth: on ? t.border.thick : t.border.hair, borderColor: on ? t.color.accept : t.color.ruleStrong, backgroundColor: on ? t.color.acceptSunk : t.color.surfaceRaised }}
    >
      <View aria-hidden style={{ width: 26, height: 26, borderRadius: t.radius.sm, borderWidth: t.border.thick, borderColor: on ? t.color.accept : t.color.ruleStrong, backgroundColor: on ? t.color.accept : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Check color={t.color.inkInverse} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <AppText style={{ fontWeight: t.font.weight.bold }}>{title}</AppText>
        {detail ? <AppText variant="caption" numberOfLines={1}>{detail}</AppText> : null}
      </View>
      {aside ?? null}
    </Pressable>
  );
}
