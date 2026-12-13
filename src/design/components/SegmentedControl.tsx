'use client';

import React from 'react';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  segments: ReadonlyArray<Segment<T>>;
  value: T;
  onChange(value: T): void;
}

/**
 * 서로 배타적인 몇 개 중 하나를 고르는 줄.
 *
 * 강조 칸이 순간이동하지 않고 미끄러진다 —— 어디에서 어디로 옮겨 갔는지가
 * 눈에 남아야 방금 무엇을 눌렀는지 되짚지 않아도 된다.
 */
export const SegmentedControl = <T extends string>({
  segments,
  value,
  onChange,
}: SegmentedControlProps<T>) => {
  const index = Math.max(
    0,
    segments.findIndex(segment => segment.value === value),
  );
  const width = 100 / segments.length;

  return (
    <div className="relative flex rounded-2xl bg-surface p-1">
      <span
        aria-hidden
        className="absolute top-1 bottom-1 rounded-xl bg-surfaceRaised transition-transform duration-200 ease-out"
        style={{
          width: `calc(${width}% - 0.5rem)`,
          transform: `translateX(calc(${index * 100}% + ${index * 0.5}rem))`,
        }}
      />
      {segments.map(segment => {
        const selected = segment.value === value;
        return (
          <button
            key={segment.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(segment.value)}
            style={{width: `${width}%`}}
            className={`relative z-10 py-2.5 text-sm transition ${
              selected ? 'font-bold text-content' : 'font-medium text-contentSubtle'
            }`}>
            {segment.label}
          </button>
        );
      })}
    </div>
  );
};
