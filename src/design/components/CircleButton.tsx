'use client';

import React from 'react';

type Size = 'sm' | 'md' | 'lg';
type Tone = 'accent' | 'surface';

interface CircleButtonProps {
  glyph: string;
  onClick(): void;
  label: string;
  size?: Size;
  tone?: Tone;
}

const SIZE: Record<Size, string> = {
  sm: 'w-10 h-10 text-base',
  md: 'w-16 h-16 text-xl',
  lg: 'w-20 h-20 text-2xl',
};

const TONE: Record<Tone, string> = {
  accent: 'bg-accent text-onAccent',
  surface: 'bg-surfaceRaised text-content',
};

/** 재생 컨트롤이 공유하는 원형 버튼. */
export const CircleButton = ({
  glyph,
  onClick,
  label,
  size = 'md',
  tone = 'surface',
}: CircleButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={`${SIZE[size]} ${TONE[tone]} rounded-full grid place-items-center font-bold transition active:scale-90`}>
    {glyph}
  </button>
);
