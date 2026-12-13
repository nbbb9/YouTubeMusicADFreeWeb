'use client';

import React from 'react';

/**
 * 잠자기 아이콘. 테두리 원 하나와 바늘 둘로 그린 시계.
 *
 * 이모지(⏰)를 쓰지 않는다 —— OS·폰트마다 그림이 달라지고 색도 제어할 수 없다.
 * 4시 정각으로 그린다: 나란히 세우면 작게 줄었을 때 체크 표시처럼 보인다.
 */
export const SleepIcon = ({size = 20}: {size?: number}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
    <path d="M12 12V5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M12 12l4 2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
