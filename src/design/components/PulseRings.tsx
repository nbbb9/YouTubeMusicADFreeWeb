'use client';

import React from 'react';

/** 한 고리가 퍼졌다 사라지기까지(ms). */
const CYCLE_MS = 2800;
const RING_COUNT = 3;

/**
 * 천천히 퍼지는 고리.
 *
 * 아무것도 틀지 않았을 때 화면이 정지 사진처럼 보이지 않게 한다. 소리와는 무관하다
 * —— 재생 중인 것처럼 보이면 안 되므로 빠르거나 튀는 움직임은 쓰지 않는다.
 */
export const PulseRings = ({size}: {size: number}) => (
  <div className="relative grid place-items-center" style={{width: size, height: size}}>
    {Array.from({length: RING_COUNT}, (_unused, index) => (
      <span
        key={index}
        className="absolute rounded-full border-2 border-brand ytm-pulse"
        style={{
          width: size,
          height: size,
          animationDuration: `${CYCLE_MS}ms`,
          animationDelay: `${(index * CYCLE_MS) / RING_COUNT}ms`,
        }}
      />
    ))}
  </div>
);
