'use client';

import React from 'react';

import {FadeInImage} from '@/design';

/**
 * 커버 이미지.
 *
 * 크기는 부모가 정한다. 커버가 없을 때도 같은 자리를 차지하므로 도착하는 순간
 * 화면이 흔들리지 않는다.
 */
export const AlbumArt = ({src, isLoading}: {src: string; isLoading: boolean}) => (
  <div className="relative h-full w-full overflow-hidden rounded-art bg-surface">
    {src ? (
      <FadeInImage src={src} className="h-full w-full object-cover" />
    ) : (
      <div className="grid h-full place-items-center text-5xl text-contentFaint">♪</div>
    )}

    {/*
      커버를 지우지 않고 그 위에 덮는다. 다음 곡을 고르는 순간 화면이
      빈 사각형으로 돌아가면 오히려 뭔가 잘못된 것처럼 보인다.
    */}
    {isLoading ? (
      <div className="absolute inset-0 grid place-items-center bg-black/45">
        <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-brand border-t-transparent" />
      </div>
    ) : null}
  </div>
);
