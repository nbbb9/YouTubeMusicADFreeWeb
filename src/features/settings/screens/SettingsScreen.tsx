'use client';

import React from 'react';

import {SegmentedControl, themes, useTheme} from '@/design';
import type {ThemeMode, ThemeName} from '@/design';
import {useI18n} from '@/i18n';
import type {Language} from '@/i18n';

import version from '../../../../version.json';

const THEME_NAMES: ReadonlyArray<ThemeName> = ['classic', 'aurora'];
const MODES: ReadonlyArray<ThemeMode> = ['light', 'dark', 'system'];
const LANGUAGES: ReadonlyArray<Language> = ['system', 'ko', 'en', 'ja'];

interface SettingsScreenProps {
  savedAt: string;
}

/**
 * 설정 화면.
 *
 * 값을 들고 있지 않다. 고른 것을 ThemeProvider·I18nProvider 에 넘기기만 하고,
 * 저장과 적용은 그쪽이 맡는다 —— 앱 버전과 같은 구조다.
 */
export const SettingsScreen = ({savedAt}: SettingsScreenProps) => {
  const {appearance, isDark, setTheme, setMode} = useTheme();
  const {language, setLanguage, t} = useI18n();

  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto px-4 pb-32 pt-2">
      <h1 className="mb-6 text-[32px] font-extrabold tracking-tight">{t('settings.title')}</h1>

      <Section title={t('settings.appearance')}>
        <p className="mb-2 text-xs text-contentSubtle">{t('settings.theme')}</p>
        <div className="mb-5 flex gap-3">
          {THEME_NAMES.map(name => {
            const palette = themes[name][isDark ? 'dark' : 'light'];
            const selected = appearance.theme === name;
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={t(`settings.theme.${name}`)}
                onClick={() => setTheme(name)}
                className="flex-1 transition active:scale-[0.98]">
                {/* 미리보기 안쪽은 지금 테마가 아니라 그 테마의 색이다. */}
                <span
                  className="block overflow-hidden rounded-2xl border-2"
                  style={{borderColor: selected ? palette.brand : 'transparent'}}>
                  <span
                    className="flex h-24 flex-col justify-end gap-2 p-3"
                    style={{backgroundColor: palette.canvas}}>
                    <span
                      className="block h-3 rounded-full"
                      style={{backgroundColor: palette.surfaceRaised}}
                    />
                    <span className="flex items-center gap-2">
                      <span
                        className="block h-6 w-6 rounded-full"
                        style={{backgroundColor: palette.brand}}
                      />
                      <span
                        className="block h-3 flex-1 rounded-full"
                        style={{backgroundColor: palette.surface}}
                      />
                    </span>
                  </span>
                </span>
                <span
                  className={`mt-2 block text-center text-sm ${
                    selected ? 'font-bold text-content' : 'font-medium text-contentSubtle'
                  }`}>
                  {t(`settings.theme.${name}`)}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mb-2 text-xs text-contentSubtle">{t('settings.mode')}</p>
        <SegmentedControl
          segments={MODES.map(mode => ({value: mode, label: t(`settings.mode.${mode}`)}))}
          value={appearance.mode}
          onChange={setMode}
        />
      </Section>

      <Section title={t('settings.language')}>
        {LANGUAGES.map(item => (
          <ChoiceRow
            key={item}
            label={t(`settings.language.${item}`)}
            selected={language === item}
            onClick={() => setLanguage(item)}
          />
        ))}
      </Section>

      <Section title={t('settings.about')}>
        <Row label={t('settings.version')} value={version.version} />
        {savedAt ? (
          <Row label={t('settings.connectedAt')} value={new Date(savedAt).toLocaleString()} />
        ) : null}
      </Section>
    </div>
  );
};

const Section = ({title, children}: {title: string; children: React.ReactNode}) => (
  <section className="mb-7">
    <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-contentMuted">
      {title}
    </h2>
    <div className="rounded-3xl bg-surface p-4">{children}</div>
  </section>
);

const Row = ({label, value}: {label: string; value: string}) => (
  <div className="flex items-center justify-between py-1">
    <span className="text-base text-contentMuted">{label}</span>
    <span className="text-base font-semibold tabular-nums">{value}</span>
  </div>
);

const ChoiceRow = ({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick(): void;
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    aria-label={label}
    onClick={onClick}
    className="flex w-full items-center justify-between py-3 text-left transition active:opacity-60">
    <span className={`text-base ${selected ? 'font-semibold text-content' : 'text-contentMuted'}`}>
      {label}
    </span>
    <span
      className={`grid h-5 w-5 place-items-center rounded-full border-2 ${
        selected ? 'border-brand' : 'border-border'
      }`}>
      {selected ? <span className="h-2.5 w-2.5 rounded-full bg-brand" /> : null}
    </span>
  </button>
);
