/**
 * /v2/device — เครื่องนี้ (farm mockup 1, the drawer's device group):
 * settings of THIS device only, never synced and never in the event log —
 * screen theme, the text size (E03-S08), the hold time to count a basket (D-79), how a short basket is
 * recorded (E04-S16), the spoken count,
 * the date era (D-74 F14), the language and, on the web, the browser tab
 * icon (E03-S10). Last, apart from the settings, a view-only link to the
 * icon catalogue. Each is remembered on the device
 * by its own provider or preference store.
 */

import { useState } from 'react';
import { View } from 'react-native';

import type { ColorScheme } from '../../design/tokens';
import { validHoldMs } from '../core/master';
import type { Era } from '../core/thai-date';
import { useI18n, useT, type Locale } from '../i18n';
import { useSpeech } from '../speech';
import { readCountMode, readHoldMs, writeCountMode, writeHoldMs, type CountMode } from '../store/hold-preference';
import { readWeighMode, writeWeighMode, type WeighMode } from '../store/weigh-mode-preference';
import { useThemeControls, useTheme, type TextSize } from '../theme';
import { AppText, Card, CardLabel, SegmentedControl } from '../ui';
import { FaviconCard } from '../ui/favicon/FaviconCard';
import { AppVersionCard } from './app-update';
import { DevIconsLink } from './device-dev-icons';
import { FarmScreen, Stepper } from './farm/pieces';
import { V2_HOME } from './routes';

export function V2Device() {
  const t = useTheme();
  const msg = useT();
  const { scheme, setScheme, textSize, setTextSize } = useThemeControls();
  const { locale, setLocale, era, toggleEra } = useI18n();
  const { speechOn, setSpeechOn } = useSpeech();
  const [holdMs, setHoldMs] = useState(readHoldMs);
  const [countMode, setCountMode] = useState<CountMode>(readCountMode);
  const [weighMode, setWeighMode] = useState<WeighMode>(readWeighMode);

  const changeHold = (ms: number) => {
    if (!validHoldMs(ms)) return;
    writeHoldMs(ms);
    setHoldMs(ms);
  };
  const section = (label: string, control: React.ReactNode, note?: string) => (
    <Card>
      <CardLabel>{label}</CardLabel>
      <View style={{ gap: t.space.sm }}>
        {control}
        {note ? <AppText variant="bodySm">{note}</AppText> : null}
      </View>
    </Card>
  );

  return (
    <FarmScreen title={msg('v2.device')} subtitle={msg('menu.device')} fallback={V2_HOME} testID="device">
      {/* E01-S31 RL-4 / E01-S19: the app's version and the reload button, top card (S19-Q3). */}
      <AppVersionCard />
      {section(
        msg('settings.theme'),
        <SegmentedControl<ColorScheme>
          testID="device-theme"
          value={scheme}
          onChange={setScheme}
          options={[
            { value: 'light', label: msg('common.themeLight') },
            { value: 'dark', label: msg('common.themeDark') },
          ]}
        />,
        msg('settings.themeNote'),
      )}
      {section(
        msg('settings.textSize'),
        <SegmentedControl<TextSize>
          testID="device-text-size"
          value={textSize}
          onChange={setTextSize}
          options={[
            { value: 's', label: msg('v2f.textSizeS') },
            { value: 'm', label: msg('v2f.textSizeM') },
            { value: 'l', label: msg('v2f.textSizeL') },
          ]}
        />,
        msg('settings.textSizeNote'),
      )}
      {section(
        msg('saleSettings.countMode'),
        <SegmentedControl<CountMode>
          testID="device-count-mode"
          value={countMode}
          onChange={(m) => {
            writeCountMode(m);
            setCountMode(m);
          }}
          options={[
            { value: 'hold', label: msg('saleSettings.countHold') },
            { value: 'tap', label: msg('saleSettings.countTap') },
          ]}
        />,
      )}
      {countMode === 'hold' ? section(
        msg('saleSettings.hold'),
        <Stepper
          look="square"
          testID="device-hold"
          label={msg('saleSettings.hold')}
          value={(holdMs / 1000).toFixed(1)}
          unit={msg('v2f.secondsUnit')}
          onLess={() => changeHold(holdMs - 100)}
          onMore={() => changeHold(holdMs + 100)}
        />,
      ) : null}
      {section(
        msg('v2.weighMode'),
        <SegmentedControl<WeighMode>
          testID="device-weigh-mode"
          value={weighMode}
          onChange={(m) => {
            writeWeighMode(m);
            setWeighMode(m);
          }}
          options={[
            { value: 'type', label: msg('v2.weighModeType') },
            { value: 'dial', label: msg('v2.weighModeDial') },
          ]}
        />,
        msg('v2.weighModeNote'),
      )}
      {section(
        msg('settings.speech'),
        <SegmentedControl<'on' | 'off'>
          testID="device-speech"
          value={speechOn ? 'on' : 'off'}
          onChange={(v) => setSpeechOn(v === 'on')}
          options={[
            { value: 'on', label: msg('common.speechOn') },
            { value: 'off', label: msg('common.speechOff') },
          ]}
        />,
        msg('settings.speechNote'),
      )}
      {section(
        msg('v2f.era'),
        <SegmentedControl<Era>
          testID="device-era"
          value={era}
          onChange={(e) => e !== era && toggleEra()}
          options={[
            { value: 'be', label: msg('date.eraBe') },
            { value: 'ce', label: msg('date.eraCe') },
          ]}
        />,
        msg('v2f.eraNote'),
      )}
      {section(
        msg('settings.language'),
        <SegmentedControl<Locale>
          testID="device-language"
          value={locale}
          onChange={setLocale}
          // Each language names itself, in itself.
          options={[
            { value: 'th', label: 'ไทย' },
            { value: 'en', label: 'English' },
          ]}
        />,
        msg('settings.languageNote'),
      )}
      <FaviconCard />
      <DevIconsLink />
    </FarmScreen>
  );
}
