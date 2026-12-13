'use client';

import React, {useEffect} from 'react';

interface BottomSheetProps {
  visible: boolean;
  onClose(): void;
  children: React.ReactNode;
  /** 화면 높이 대비 시트 높이. */
  heightRatio?: number;
}

/**
 * 아래에서 올라오는 시트.
 *
 * 열려 있는 동안 뒤 배경이 스크롤되지 않게 막는다 —— 모바일 브라우저에서 시트를
 * 끌다가 페이지가 같이 움직이면 조작이 어긋난 것처럼 느껴진다.
 */
export const BottomSheet = ({visible, onClose, children, heightRatio = 0.72}: BottomSheetProps) => {
  useEffect(() => {
    if (!visible) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, onClose]);

  return (
    <div
      className={`fixed inset-0 z-40 transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!visible}>
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />

      <div
        role="dialog"
        className={`absolute inset-x-0 bottom-0 flex flex-col rounded-t-3xl bg-surface border-t border-border transition-transform duration-300 ease-out ${
          visible ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{height: `${Math.round(heightRatio * 100)}dvh`}}>
        {/* 끌어 내릴 수 있다는 표시. 실제 드래그는 배경 누르기로 대신한다. */}
        <div className="mx-auto mt-3 mb-2 h-1 w-10 rounded-full bg-border" />
        <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
};
