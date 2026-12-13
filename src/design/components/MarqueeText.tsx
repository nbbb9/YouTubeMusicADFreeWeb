'use client';

import React, {useEffect, useRef, useState} from 'react';

interface MarqueeTextProps {
  children: string;
  className?: string;
  align?: 'center' | 'left';
}

/** 1초에 흐르는 거리(px). 읽을 수 있을 만큼 느리게. */
const SPEED = 30;

/**
 * 넘칠 때만 옆으로 흐르는 한 줄.
 *
 * 유튜브 제목은 대체로 길다. 두 줄로 접으면 화면이 출렁이고 그래도 잘리므로,
 * 한 줄로 두고 넘칠 때만 흘린다.
 *
 * 넘치는지는 **실제로 재서** 판단한다. 글자 수로 어림하면 글꼴·언어에 따라 틀린다.
 */
export const MarqueeText = ({children, className = '', align = 'center'}: MarqueeTextProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) {
      return;
    }
    const overflow = text.scrollWidth - box.clientWidth;
    setShift(overflow > 4 ? overflow : 0);
  }, [children]);

  return (
    <div
      ref={boxRef}
      className={`w-full overflow-hidden whitespace-nowrap ${align === 'center' ? 'text-center' : 'text-left'}`}>
      <span
        ref={textRef}
        className={`inline-block ${className} ${shift ? 'ytm-marquee' : ''}`}
        style={
          shift
            ? ({
                ['--marquee-shift' as string]: `-${shift}px`,
                animationDuration: `${Math.max(3, shift / SPEED)}s`,
              } as React.CSSProperties)
            : undefined
        }>
        {children}
      </span>
    </div>
  );
};
