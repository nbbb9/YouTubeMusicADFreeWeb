'use client';

import React from 'react';

import {PulseRings} from './PulseRings';

/** 기본 지름(px). 대기 화면과 스플래시가 같은 크기를 써야 전환이 이어져 보인다. */
const DEFAULT_SIZE = 132;

/**
 * 천천히 퍼지는 고리 한가운데 음표가 놓인 원반.
 *
 * 대기 화면과 스플래시가 같은 그림을 쓴다. 두 화면은 실제로 이어서 나타나므로,
 * 서로 다른 그림이면 확인이 끝나는 순간 화면이 갈아엎히는 것처럼 보인다.
 */
export const PulseDisc = ({size = DEFAULT_SIZE}: {size?: number}) => (
  <div className="relative grid place-items-center">
    <PulseRings size={size} />
    <div
      className="absolute rounded-full bg-surface grid place-items-center text-brand text-5xl"
      style={{width: size, height: size}}>
      ♪
    </div>
  </div>
);
