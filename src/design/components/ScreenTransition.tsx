'use client';

import React, {useEffect, useState} from 'react';

/**
 * 탭을 옮길 때 새 화면이 살짝 올라오며 나타난다.
 *
 * 딱 바뀌면 눌렀는지 화면이 원래 그랬는지 구분이 안 간다. 짧게 올라오는 것만으로
 * "지금 바뀌었다"가 전해진다.
 */
export const ScreenTransition = ({id, children}: {id: string; children: React.ReactNode}) => {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    setShown(false);
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [id]);

  return (
    <div
      className={`h-full transition-all duration-300 ease-out ${
        shown ? 'translate-y-0 opacity-100' : 'translate-y-2.5 opacity-0'
      }`}>
      {children}
    </div>
  );
};
