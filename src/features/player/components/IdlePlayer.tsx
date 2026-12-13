'use client';

import React from 'react';

import {PillButton, PulseDisc} from '@/design';
import {useTranslate} from '@/i18n';

/**
 * 아직 아무것도 틀지 않았을 때의 재생 화면.
 *
 * 멈춰 있는 재생바와 아무 데도 닿지 않는 버튼을 보여 주는 대신, 다음에 할 일을
 * 말해 준다.
 */
export const IdlePlayer = ({onOpenLibrary}: {onOpenLibrary(): void}) => {
  const t = useTranslate();

  return (
    <div className="grid h-full place-items-center px-10">
      <div className="flex flex-col items-center text-center">
        <PulseDisc />
        <h2 className="mt-10 text-xl font-bold tracking-tight">{t('player.nothingTitle')}</h2>
        <p className="mt-2 text-sm text-contentSubtle">{t('player.nothingHint')}</p>
        <div className="mt-7">
          <PillButton label={t('player.openLibrary')} onClick={onOpenLibrary} />
        </div>
      </div>
    </div>
  );
};
