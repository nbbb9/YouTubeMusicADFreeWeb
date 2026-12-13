'use client';

import React, {useState} from 'react';

import {PillButton} from '@/design';
import {useTranslate} from '@/i18n';

interface CookieSetupPanelProps {
  onConnect(value: string): Promise<boolean>;
  isBusy: boolean;
  error: string;
}

/**
 * 쿠키를 직접 붙여 넣어 연결한다.
 *
 * 구글 로그인을 설정하지 않은 서버를 위한 받침이다. 쿠키를 손으로 조립하라고
 * 하면 거의 틀리므로, 개발자도구의 "Copy as cURL" 을 통째로 받아 서버가 파싱한다.
 */
export const CookieSetupPanel = ({onConnect, isBusy, error}: CookieSetupPanelProps) => {
  const t = useTranslate();
  const [value, setValue] = useState('');

  return (
    <div>
      <h2 className="text-center text-sm font-semibold text-contentMuted">{t('setup.headline')}</h2>

      <div className="mt-4 rounded-2xl bg-surface p-4 text-[13px] leading-6 text-contentMuted">
        {t('setup.how')}
      </div>
      <p className="mt-2 px-1 text-xs leading-5 text-contentFaint">{t('setup.howAlt')}</p>

      <textarea
        value={value}
        onChange={event => setValue(event.target.value)}
        placeholder={t('setup.placeholder')}
        spellCheck={false}
        rows={4}
        className="mt-4 w-full resize-none rounded-2xl border border-border bg-surface p-4 font-mono text-xs text-content outline-none focus:border-brand"
      />

      {error ? <p className="mt-3 text-sm text-brand">{error}</p> : null}

      <p className="mt-3 text-xs leading-5 text-contentFaint">⚠️ {t('setup.warning')}</p>

      <div className="mt-5 flex justify-center">
        <PillButton
          label={isBusy ? t('setup.saving') : t('setup.save')}
          tone="surface"
          onClick={() => {
            if (value.trim() && !isBusy) {
              void onConnect(value);
            }
          }}
          disabled={isBusy || !value.trim()}
        />
      </div>
    </div>
  );
};
