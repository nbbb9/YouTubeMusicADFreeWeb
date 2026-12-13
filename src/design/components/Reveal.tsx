'use client';

import React, {useEffect, useState} from 'react';

/**
 * 나타날 땐 올라오면서, 사라질 땐 내려가면서.
 *
 * 조건부 렌더링만 하면 미니 플레이어 같은 것이 툭 나타났다 툭 사라진다.
 * 사라지는 애니메이션이 끝날 때까지 붙잡고 있다가 그때 내린다.
 */
export const Reveal = ({visible, children}: {visible: boolean; children: React.ReactNode}) => {
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      return;
    }
    const timer = setTimeout(() => setMounted(false), 240);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!mounted) {
    return null;
  }

  return (
    <div
      className={`transition-all duration-200 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
      }`}>
      {children}
    </div>
  );
};
