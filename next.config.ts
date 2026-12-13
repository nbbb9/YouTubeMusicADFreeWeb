import type {NextConfig} from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  /* 썸네일은 유튜브 CDN 에서 바로 받는다. 서버를 거칠 이유가 없다. */
  images: {remotePatterns: [{protocol: 'https', hostname: '*.ytimg.com'}, {protocol: 'https', hostname: '*.ggpht.com'}]},
  /*
   * youtubei.js 는 번들하지 않고 Node 가 node_modules 에서 그대로 읽게 한다. 실행 환경별 진입점
   * (node·web·deno)을 package.json 의 exports 로 나눠 두었고, 서버에는 node 쪽이 필요하다.
   */
  serverExternalPackages: ['youtubei.js'],
};

export default config;
