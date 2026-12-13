'use client';

import React from 'react';

type Tone = 'accent' | 'surface';

interface PillButtonProps {
  label: string;
  onClick(): void;
  tone?: Tone;
  disabled?: boolean;
}

const TONE: Record<Tone, string> = {
  accent: 'bg-accent text-onAccent',
  surface: 'bg-surfaceRaised text-content',
};

/** 짧은 액션에 쓰는 알약 버튼. 누르면 살짝 눌린다. */
export const PillButton = ({label, onClick, tone = 'accent', disabled}: PillButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className={`${TONE[tone]} px-4 py-2 rounded-full text-xs font-bold transition active:scale-95 disabled:opacity-50`}>
    {label}
  </button>
);
