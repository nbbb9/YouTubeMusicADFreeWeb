'use client';

import React from 'react';

import {BottomSheet, PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

import {MIN_FADE_MINUTES, canFadeOut} from '../SleepTimerService';
import type {SleepTimerSnapshot} from '../SleepTimerService';
import type {SleepTimerSettings} from '../sleepTimerStorage';

interface SleepTimerSheetProps {
  visible: boolean;
  playlists: Playlist[];
  settings: SleepTimerSettings;
  status: SleepTimerSnapshot;
  onClose(): void;
  onChange(settings: SleepTimerSettings): void;
  onStart(): void;
  onStop(): void;
}

/** 분 단위로 조절한다. 1분 미만으로는 내려가지 않는다. */
const MINUTE_STEP = 1;
const clampMinutes = (value: number) => Math.max(1, Math.min(600, value));

export const SleepTimerSheet = ({
  visible,
  playlists,
  settings,
  status,
  onClose,
  onChange,
  onStart,
  onStop,
}: SleepTimerSheetProps) => {
  const t = useTranslate();

  const hours = Math.floor(settings.durationMinutes / 60);
  const minutes = settings.durationMinutes % 60;
  const fadeAllowed = canFadeOut(settings.durationMinutes);
  const canStart = !!settings.playlistId && !status.isRunning && !status.isWaitingForPlayback;

  const setDuration = (total: number) =>
    onChange({...settings, durationMinutes: clampMinutes(total)});

  const describe = () => {
    if (status.isWaitingForPlayback) {
      return t('sleep.waiting');
    }
    if (!status.isRunning) {
      return t('sleep.idle');
    }
    const totalMinutes = Math.ceil(status.remainingMs / 60_000);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    const time =
      h > 0 ? t('sleep.durationHM', {hours: h, minutes: m}) : t('sleep.minutesValue', {count: m});
    return t('sleep.running', {time}) + (status.isFading ? t('sleep.fading') : '');
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <div className="flex items-center justify-between px-5 pb-3">
        <div className="min-w-0 flex-1 pr-3">
          <h2 className="text-lg font-bold tracking-tight">{t('sleep.title')}</h2>
          <p className="mt-0.5 text-xs text-contentSubtle">{describe()}</p>
        </div>
        {status.isRunning || status.isWaitingForPlayback ? (
          <PillButton label={t('common.stop')} tone="surface" onClick={onStop} />
        ) : (
          <PillButton label={t('common.start')} onClick={onStart} disabled={!canStart} />
        )}
      </div>

      <div className="px-5 pb-8">
        <Section title={t('sleep.playlistSection')}>
          {playlists.length ? (
            playlists.map(item => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={item.id === settings.playlistId}
                aria-label={item.title}
                onClick={() => onChange({...settings, playlistId: item.id})}
                className="flex w-full items-center gap-3 py-2.5 text-left">
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                    item.id === settings.playlistId ? 'border-brand' : 'border-border'
                  }`}>
                  {item.id === settings.playlistId ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                  ) : null}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-base ${
                    item.id === settings.playlistId ? 'text-content' : 'text-contentMuted'
                  }`}>
                  {item.title}
                </span>
              </button>
            ))
          ) : (
            <p className="py-2 text-sm text-contentSubtle">{t('sleep.noPlaylists')}</p>
          )}
        </Section>

        <Section title={t('sleep.durationSection')}>
          <Stepper
            label={t('sleep.hoursLabel')}
            display={t('sleep.hoursValue', {count: hours})}
            onDecrease={() => setDuration(settings.durationMinutes - 60)}
            onIncrease={() => setDuration(settings.durationMinutes + 60)}
          />
          <Stepper
            label={t('sleep.minutesLabel')}
            display={t('sleep.minutesValue', {count: minutes})}
            onDecrease={() => setDuration(settings.durationMinutes - MINUTE_STEP)}
            onIncrease={() => setDuration(settings.durationMinutes + MINUTE_STEP)}
          />
        </Section>

        <Section title={t('sleep.endingSection')}>
          <div className="flex items-center justify-between py-2">
            <div className="mr-3 flex-1">
              <p className={`text-base ${fadeAllowed ? 'text-content' : 'text-contentFaint'}`}>
                {t('sleep.fadeTitle')}
              </p>
              <p className="mt-0.5 text-xs text-contentSubtle">
                {fadeAllowed ? t('sleep.fadeOn') : t('sleep.fadeOff', {count: MIN_FADE_MINUTES})}
              </p>
            </div>
            {/*
              쓸 수 없을 때는 꺼진 모습으로 보여 준다. 저장된 값은 그대로 두므로
              시간을 다시 늘리면 원래 설정으로 돌아온다.
            */}
            <button
              type="button"
              role="switch"
              aria-checked={settings.fadeOut && fadeAllowed}
              aria-label={t('sleep.fadeTitle')}
              disabled={!fadeAllowed}
              onClick={() => onChange({...settings, fadeOut: !settings.fadeOut})}
              className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${
                settings.fadeOut && fadeAllowed ? 'bg-brand' : 'bg-border'
              }`}>
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-content transition-transform ${
                  settings.fadeOut && fadeAllowed ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </Section>
      </div>
    </BottomSheet>
  );
};

const Section = ({title, children}: {title: string; children: React.ReactNode}) => (
  <div className="mt-4">
    <p className="mb-1 text-xs font-semibold text-contentMuted">{title}</p>
    {children}
  </div>
);

const Stepper = ({
  label,
  display,
  onDecrease,
  onIncrease,
}: {
  label: string;
  display: string;
  onDecrease(): void;
  onIncrease(): void;
}) => {
  const t = useTranslate();

  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-base">{label}</span>
      <div className="flex items-center">
        <StepButton label={t('sleep.decrease', {label})} glyph="−" onClick={onDecrease} />
        <span className="w-20 text-center text-base font-semibold tabular-nums">{display}</span>
        <StepButton label={t('sleep.increase', {label})} glyph="+" onClick={onIncrease} />
      </div>
    </div>
  );
};

const StepButton = ({label, glyph, onClick}: {label: string; glyph: string; onClick(): void}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="grid h-9 w-9 place-items-center rounded-full bg-surfaceRaised text-lg font-bold transition active:scale-90">
    {glyph}
  </button>
);
