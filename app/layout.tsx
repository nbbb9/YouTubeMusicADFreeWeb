import type {Metadata, Viewport} from 'next';

import './globals.css';
import {Providers} from './providers';

export const metadata: Metadata = {
  title: 'YtMusicAdFree',
  description: '유튜브 재생목록을 광고 없이 소리만 재생합니다.',
  appleWebApp: {capable: true, statusBarStyle: 'black-translucent', title: 'YtMusicAdFree'},
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#08080a',
};

/**
 * 첫 페인트 전에 저장된 테마를 심는다.
 *
 * 앱 버전은 네이티브 상수를 동기로 읽어 첫 렌더 전에 테마를 정했다. 웹에서 그에
 * 대응하는 자리가 여기다 —— React 가 붙기 전에 돌아야 흰 화면이 번쩍이지 않는다.
 * 토큰 값을 문자열로 박아 넣는 대신, 최소한의 두 색(배경·글자)만 미리 칠한다.
 */
const PAINT_EARLY = `
(function () {
  try {
    var mode = localStorage.getItem('ytm.mode') || 'system';
    var dark = mode === 'dark' ||
      (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var theme = localStorage.getItem('ytm.theme') || 'classic';
    var canvas = dark ? (theme === 'aurora' ? '11 10 18' : '8 8 10')
                      : (theme === 'aurora' ? '251 250 255' : '255 255 255');
    var content = dark ? (theme === 'aurora' ? '244 242 255' : '250 250 250')
                       : (theme === 'aurora' ? '23 21 40' : '15 15 18');
    var root = document.documentElement;
    root.style.setProperty('--color-canvas', canvas);
    root.style.setProperty('--color-content', content);
    root.style.colorScheme = dark ? 'dark' : 'light';
    if (dark) { root.classList.add('dark'); }
  } catch (e) {}
})();
`;

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: PAINT_EARLY}} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
