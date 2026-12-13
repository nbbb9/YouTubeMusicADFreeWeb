'use client';

import React, {useEffect, useState} from 'react';

interface FadeInImageProps {
  src: string;
  className?: string;
  alt?: string;
}

/**
 * 다 받은 뒤에 떠오르는 그림.
 *
 * 썸네일은 유튜브 CDN 에서 온다. 도착하는 순간 툭 튀어나오면 목록을 넘길 때마다
 * 화면이 깜빡이는 것처럼 보인다. 주소가 바뀌면 다시 0 에서 시작한다.
 */
export const FadeInImage = ({src, className = '', alt = ''}: FadeInImageProps) => {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => setLoaded(false), [src]);

  if (!src) {
    return null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onLoad={() => setLoaded(true)}
      referrerPolicy="no-referrer"
      className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
};
