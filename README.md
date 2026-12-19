# YtMusicAdFree **Web**

[YtMusicAdFree](../YtMusicAdFree)(안드로이드 앱)의 **웹 버전**. 개인 서버에 올려
브라우저에서 쓴다. 두 프로젝트는 이름에 `Web` 이 붙는지로만 구분한다.

```
YtMusicAdFree      안드로이드 앱 (React Native)
YtMusicAdFreeWeb   웹 (Next.js)   ← 여기
```

---

## 앱 버전과 무엇이 다른가

**엔진이 정반대다.** 같은 목적을 완전히 다른 방법으로 달성한다.

| | 앱 | 웹 |
|---|---|---|
| 유튜브를 어떻게 구동하나 | 화면 밖 WebView 로 youtube.com 을 **띄운다** | 서버가 InnerTube API 를 **호출한다** |
| 광고를 어떻게 없애나 | 응답을 가로채고 DOM 에서 걷어낸다 | **미디어 파일을 직접 받아** `<audio>` 로 튼다 — 광고가 낄 자리가 없다 |
| 재생 | 유튜브 플레이어 | `<audio>` |
| 잠금화면 컨트롤 | 포그라운드 서비스 + MediaSession | **Media Session API** (브라우저가 해 준다) |
| 배포 | APK 전달 / TestFlight | **URL 하나** |

### 웹에서는 앱의 방식이 성립하지 않는다

이 프로젝트가 따로 존재하는 이유다. 브라우저에서는 네 겹으로 막힌다.

1. youtube.com 은 `X-Frame-Options` 를 보낸다 → **iframe 에 띄울 수조차 없다**
2. 교차 출처 iframe 은 DOM 접근·스크립트 주입이 **원천 불가**
3. `SAPISID` 는 `.youtube.com` 소속 쿠키 → 내 도메인에서 읽을 수 없다
4. `youtubei/v1/*` 를 `credentials: 'include'` 로 부를 수 없다 (CORS)

그래서 **서버가 대신 한다.**

---

## 동작 원리

```
브라우저  ──  내 서버  ──  YouTube InnerTube API
 <audio>      쿠키 보관
              스트림 URL 추출
              오디오 중계
```

### 1. 조회는 WEB, 재생은 MWEB 의 itag 18 (youtubei.js)

InnerTube 는 "어떤 클라이언트인가"에 따라 전혀 다르게 답한다. 2026-12 실측
(공개 곡 `ybEYkSmz4W0`, 따로 적지 않으면 로그아웃 상태):

| 클라이언트 | player 응답 | 오디오 바이트 (PO 토큰 없이) |
|---|---|---|
| WEB / MWEB | ❌ `UNPLAYABLE` | — |
| WEB (로그인) | ⚠️ `OK` 지만 직접 URL 이 없다 (SABR 전용) | — |
| WEB_EMBEDDED_PLAYER, TVHTML5_SIMPLY_EMBEDDED_PLAYER | ❌ `ERROR` | — |
| ANDROID_VR, IOS_MUSIC, ANDROID_MUSIC | ❌ `LOGIN_REQUIRED` (웹 쿠키를 붙이면 HTTP 400) | — |
| IOS, ANDROID | ✅ 평문 URL | ⚠️ **앞 256KiB 만.** `bytes=0-` 와 1MiB 지점은 `403` |
| **MWEB (youtubei.js 로 호출)** | ✅ `OK` | ✅ **itag 18 은 끝까지.** 단 주소의 `n` 값을 풀어야 한다 —— 안 풀면 `403` |

**IOS·ANDROID 가 막히는 이유는 PO 토큰**(Proof of Origin)이다. 증상이 yt-dlp 의
[PO Token Guide](https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide) 와 같다.
`<audio>` 의 첫 요청이 바로 `Range: bytes=0-` 라서 대부분의 곡이 첫 요청부터 거부됐다.
토큰 없이도 끝까지 받히는 예외 영상(`dQw4w9WgXcQ`)으로 처음 검증하는 바람에, 한때 이
문서에 "IOS 는 된다"고 잘못 적었었다.

**PO 토큰을 직접 만드는 길은 막다른 길이었다.** `bgutils-js` 로 Node 안에서 BotGuard 를
돌리면 토큰은 0.4초면 나온다. 그런데 토큰을 붙이면 WEB·MWEB·ANDROID 는 SABR 전용(직접 URL
없음)으로 바뀌고, IOS 는 웹에서 만든 토큰을 거부한다(403).

**남은 길이 MWEB 의 itag 18 이다** —— 360p 영상과 AAC 소리를 한 파일에 담은 MP4.
2분에서 10시간짜리까지 8곡 모두 PO 토큰 없이 처음·중간·끝이 `206` 으로 받혔고, 주소를 새로
받아도 같았다. 조건이 하나 있다. 주소의 `n` 값을 YouTube 플레이어 코드로 풀어야 한다
(안 풀면 `403`, 풀면 초당 11MiB). 이 일은 [youtubei.js](https://github.com/LuanRT/YouTube.js)
에 맡겼다. 같은 MWEB 이라도 직접 부르면 `UNPLAYABLE`, youtubei.js 로 부르면 `OK` 다 ——
무엇이 갈랐는지는 따로 재지 않았다.

그래서 길이 둘이다:

- 보관함·계정 조회 → WEB 클라이언트를 직접 부른다 (`src/server/innertube.ts`)
- 재생 → youtubei.js 로 곡 정보를 받고 `n` 을 푼다 (`src/server/youtubePlayer.ts`).
  플레이어 코드는 프로토타입 없는 `node:vm` 컨텍스트에서 5초 제한을 걸고 돌린다
  (`src/server/decipher.ts`). 어떤 포맷을 받을지는 `src/server/stream.ts` 가 정한다 ——
  소리가 든 것 중 가장 가벼운 것.

대가(음질·대역폭·취약함)는 아래 "알려진 한계" 에 적었다.

### 2. 오디오는 반드시 서버가 중계한다

`googlevideo.com` 주소는 **요청한 IP 에 묶여 있고** 수 시간이면 만료된다.
서버가 받은 주소를 브라우저에 넘기면 403 이다. 그래서 `/api/audio/<videoId>` 가
바이트를 흘려 준다.

`Range` 헤더를 그대로 넘기는 것이 중요하다 —— 이게 없으면 탐색(seek)이 안 되고
`<audio>` 가 처음부터 다시 받는다.

탐색할 때마다 요청이 새로 오므로, 푼 주소는 기억해 다시 쓴다 —— 주소에 적힌 만료 10분
전까지, 길어도 1시간(`src/server/stream.ts`). 곡 정보 요청과 오디오 요청이 같은 기억을 본다.

처음 연 요청이 실패하면 **한 번 다시 연다.** 유튜브가 거부하면(403) 주소를 새로 풀어서,
15초 안에 첫 바이트가 오지 않으면 같은 주소로. 그래도 실패면 각각 `502`·`504` 와 이유를
돌려준다. 시한은 첫 바이트까지만이다 —— 그 뒤의 스트리밍은 몇 시간이든 끊지 않는다
(`src/server/relay.ts`). 브라우저가 요청을 버리면(탐색) 유튜브 쪽 연결도 함께 닫힌다(실측).

> ⚠️ **모든 오디오 대역폭이 서버를 통과한다.** 개인 서버로 몇 명이 듣는 규모를
> 전제로 한다. 공개할 성질의 것이 아니다.

### 3. 응답은 경로가 아니라 구조로 읽는다

유튜브는 같은 값을 감싸는 껍데기를 수시로 바꾼다. 경로를 박아 두면 그때마다
조용히 빈 목록이 된다(앱 버전에서 실제로 겪은 일이다). `src/server/walk.ts` 가
구조로 찾고, `src/server/parse.ts` 가 도메인 타입으로 옮긴다.

다만 항목의 **이름과 속 모양이 통째로 바뀌는 것**은 이 방식으로도 못 견딘다. 같은 요청에도
목록에 따라 두 모양이 온다(2026-12 실측). 새 모양을 몰라서 썸네일이 전부 비고
'좋아요 표시한 동영상'이 0곡으로 열린 적이 있다.

| | 옛 모양 | 새 모양 |
|---|---|---|
| 곡 | `playlistVideoRenderer` | `lockupViewModel` (`contentType` 이 VIDEO), 쇼츠는 `shortsLockupViewModel` |
| 재생목록 | `playlistRenderer` 등 | `lockupViewModel` (`contentType` 이 PLAYLIST) |
| 그림 | `thumbnails[]` | `sources[]` |
| 글자 | `runs` · `simpleText` | `content` |

지금은 둘 다 읽는다. 하나도 못 읽으면 서버 로그에 `[library] 재생목록 LL 0개 / 이름=개수 …` 가
남는다. 거기에 처음 보는 이름이 있으면 `parse.ts` 의 `TRACK_READERS` 에 읽는 법을 더하면 된다.

긴 목록은 100곡씩 끊겨 온다. 응답에 든 "이어보기" 표로 다음 쪽을 묻는데, 같은 모양의 표가
**둘** 온다 —— 하나는 다음 곡들, 하나는 목록 아래의 추천 선반이다. 추천 쪽 표는 40곡짜리
목록에도 붙어 온다. 그래서 `parseCursor` 는 **곡과 같은 배열에 나란히 있는 표만** 집는다.
공개 목록 38개(가장 긴 것 4,688곡)를 끝까지 넘겨 유튜브에서 직접 받은 것과 순서까지
같았다(2026-12 실측). 화면은 끝에 가까워지면, 재생 대기열은 다섯 곡 남으면 이어 받는다.

### 4. 인증 — 두 가지 방식

**구글 로그인(권장)** 과 **쿠키 붙여넣기(받침)** 가 공존한다. 서버에 OAuth 설정이
있으면 로그인 버튼이 나오고, 없으면 쿠키 화면만 나온다. 라우트는 어느 쪽인지 모른다
—— `src/server/source.ts` 의 `LibrarySource` 하나만 본다.

| | 구글 로그인 | 쿠키 붙여넣기 |
|---|---|---|
| 사용자 경험 | **버튼 하나** | 개발자도구를 열어야 함 |
| 계정 | **사람마다 자기 계정** | 서버 주인의 계정을 공유 |
| 서버가 보관 | `youtube.readonly` 범위 토큰 | **계정 쿠키 전체** |
| 보관함 출처 | YouTube Data API v3 (공식) | InnerTube |
| 나중에 볼 동영상(WL) | ❌ API 에서 제거됨(2020) | ✅ |

#### 왜 쿠키는 리다이렉트로 받아올 수 없나

"구글 로그인 화면으로 보냈다가 쿠키를 받아오면 되지 않나"는 자연스러운 발상인데,
**브라우저는 다른 사이트의 쿠키를 우리에게 보내지 않는다.** 그게 가능하면 아무
웹사이트나 방문자의 구글 세션을 가져갈 수 있다. 로그인은 성공하고 쿠키는 브라우저
안에 존재하지만, 우리만 못 본다.

OAuth 가 바로 그 흐름이다 —— 똑같이 구글로 보냈다가 돌아오는데, **쿠키 대신
일회용 코드**가 따라온다. 서버가 그것을 범위 제한 토큰으로 바꾼다.

#### 구글 로그인 켜기

`.env.example` 을 `.env.local` 로 복사하고 두 값을 채우면 된다. 발급 절차는 그 파일에
적어 두었다. **설정 전에도 앱은 그대로 동작한다** —— 쿠키 방식으로.

보안 면에서 지키는 것:

- `state` + **PKCE(S256)** 로 끼워 넣기 공격을 막는다. 돌아온 code 가 우리가 시작한
  로그인의 것인지 확인하지 않으면, 공격자가 피해자를 **공격자의 계정으로** 로그인시킬 수 있다
- 클라이언트 시크릿은 **주소에 싣지 않는다**(주소는 브라우저와 로그에 남는다)
- 세션 쿠키는 `HttpOnly` + `SameSite=Lax`. `Lax` 여야 구글에서 돌아오는 리다이렉트에
  쿠키가 실린다 —— `Strict` 면 로그인이 끝나자마자 풀린다
- 토큰 파일은 `0600`

> ⚠️ 쿠키 방식을 쓰면 `.data/session.json` 에 구글 세션 쿠키가 평문으로 들어간다.
> 이 파일을 읽을 수 있는 사람은 계정을 쓸 수 있다. 구글 로그인 쪽은 범위가
> `youtube.readonly` 로 제한된 토큰만 보관한다. `.data/` 는 `.gitignore` 에 들어 있어
> 커밋되지 않는다.

#### 알려진 제약 (공식 문서로 확인)

- **Testing 상태면 7일마다 재로그인**이 필요하다. `youtube.readonly` 는 이 만료의
  예외 대상이 아니다. 문서는 "In production 으로 바꾸면 없어진다"고 말하지 **않는다**
  —— 실제로 확인해 봐야 한다
- 문서에 **"Personal" 사용자 유형은 7일 만료와 100명 상한의 적용을 받지 않는다**는
  문장이 있다. 개인 계정이라면 이쪽을 먼저 확인할 것
- 검증받지 않은 채 production 으로 두면 "확인되지 않은 앱" 경고 화면이 뜨고
  **평생 100명 상한**이 걸린다
- 할당량은 10,000/일. 100곡 목록 한 번 여는 데 3 단위 정도라 이 규모에선 무관하다

---

## 실행

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm start
```

처음 열면 로그인 화면이 뜬다. 구글 로그인을 켜려면:

```bash
cp .env.example .env.local
```

두 값을 채우고 다시 띄우면 "Google 계정으로 로그인" 버튼이 나온다.
채우지 않으면 쿠키 붙여넣기로 쓸 수 있다.

### 테스트

```bash
npm test
```

**테스트를 믿기 전에 일부러 깨 본다.** 구현을 반대로 바꿨을 때 테스트가 실제로
실패하는지 확인하지 않으면, 통과하는 테스트가 아무것도 지키지 않고 있을 수 있다.
이 방식으로 "시계 때문에 가끔 깨지던" 테스트를 실제로 하나 잡아냈다.

---

## 구조

앱 버전과 **같은 어휘**를 쓴다. `src/` 아래 이름들이 1:1 로 대응한다.

```
app/                        Next.js 라우트 + API (프레임워크 영역)
  api/auth/google           구글 로그인 시작 · 콜백
  api/session               세션 확인 · 연결 · 해제
  api/library               보관함
  api/playlist/[id]         곡 목록
  api/track/[videoId]       곡 정보
  api/audio/[videoId]       오디오 중계 (Range 지원)

src/
├── shell/                  앱 셸 (앱 버전의 src/app/)
│   ├── AppShell.tsx        인증 갈림길 + 탭 전환 + 화면 배치
│   ├── components/         AppHeader, TabBar
│   └── navigation/         useSheetStack
│
├── core/youtube/           엔진 (화면을 모른다)
│   ├── api.ts              서버와 이야기하는 유일한 곳 (앱의 messageParser 자리)
│   ├── usePlayer.ts        ★ <audio> 제어
│   ├── useLibrary.ts       보관함 조회
│   ├── useLoadMore.ts      긴 목록 이어 받기 (보관함 · 재생 대기열 공용)
│   ├── mediaSession.ts     잠금화면 컨트롤
│   └── useStartGrace.ts    재생 준비 표시
│
├── server/                 서버 전용 (브라우저로 가지 않는다)
│   ├── source.ts           ★ 보관함 출처 고르기 (OAuth / 쿠키)
│   ├── oauth.ts            구글 로그인 (state + PKCE)
│   ├── userStore.ts        사용자별 토큰 + 세션 쿠키
│   ├── dataApi.ts          YouTube Data API v3 (OAuth 모드)
│   ├── innertube.ts        InnerTube 호출 (보관함 · 계정, WEB)
│   ├── credentials.ts      쿠키 보관 + SAPISIDHASH
│   ├── stream.ts           ★ 재생할 포맷 고르기 + 푼 주소 기억
│   ├── youtubePlayer.ts    youtubei.js 어댑터 (MWEB 곡 정보 · n 풀기)
│   ├── decipher.ts         플레이어 코드 격리 실행 (node:vm)
│   ├── timedFetch.ts       youtubei.js 요청 시간 제한
│   ├── playback.ts         재생 경로 조립 (라우트가 보는 곳)
│   ├── relay.ts            오디오 중계 (첫 바이트 시한 · 한 번 다시 열기 · 실패 사유)
│   ├── library.ts          보관함 · 곡 목록
│   ├── parse.ts            응답 → 도메인 타입
│   └── walk.ts             구조로 찾는 도구
│
├── features/               사용자 기능 (앱 버전과 같은 구성)
│   ├── player/             플레이어 · 미니 플레이어 · 재생목록 시트 · 잠자기 모드
│   ├── library/            보관함 · 상세 · 표시 목록 관리
│   ├── auth/               스플래시 · 설정 화면 · 계정 팝업 · 세션 규칙
│   └── settings/           테마 · 밝기 · 언어 · 버전
│
├── design/                 디자인 시스템
│   ├── tokens.js           ★ 앱 버전에서 **그대로 가져온** 팔레트
│   ├── ThemeProvider.tsx   CSS 변수를 :root 에 심는다
│   └── components/
│
├── i18n/                   한국어 · 영어 · 일본어 (앱 버전 사전 그대로)
├── types/   utils/   config/
```

### 앱 버전에서 그대로 가져온 것

| 파일 | 비고 |
|---|---|
| `design/tokens.js` | **단일 출처.** 테마 2종 팔레트가 양쪽에서 같다 |
| `i18n/messages/*` | 사전 3종. 웹 전용 열쇠만 더했다 |
| `features/player/SleepTimerService.ts` | 시계를 주입받는 순수 타이머 |
| `features/auth/sessionPolicy.ts` | 근거 이름만 바꿨다(쿠키 → 서버 세션) |
| `shell/navigation/useSheetStack.ts` | 뒤로가기 우선순위 |
| `core/youtube/useStartGrace.ts` | 재생 준비 표시 |
| `utils/` | 시간 서식 · 타입 좁히기 |

Tailwind 클래스(`bg-canvas`·`text-content`)가 양쪽에서 **같은 이름**이다.
앱이 nativewind 를 썼기 때문에 디자인이 거의 공짜로 넘어왔다.

### 의존 방향

```
app  →  shell  →  features  →  design / i18n
                      ↓            ↓
         core  →  types / utils / config
         server →  types / config, youtubei.js
```

`server/` 는 브라우저로 가지 않는다. `core/` 는 화면을 모른다.

youtubei.js 를 아는 것은 `server/youtubePlayer.ts` 하나다. `stream.ts` 는 `PlayerSource` 라는
좁은 인터페이스만 보므로, 추출기를 바꿔야 하는 날에는 어댑터 하나만 새로 쓰면 된다.
youtubei.js 는 번들하지 않고 Node 가 그대로 읽는다(`next.config.ts` 의 `serverExternalPackages`).

---

## 알려진 한계

- **재생은 유튜브의 빈틈 하나에 기대고 있다.** MWEB 의 itag 18 이 PO 토큰 없이 받히는
  것은 정책이라기보다 남은 구멍이다("동작 원리 1"). 앱 버전은 유튜브가 조이면 조용히
  느려지는 정도였지만, 이 방식은 막히는 그날로 재생이 멈춘다. 그때는 그 표를 다시 재고,
  PO 토큰을 갖춘 추출기(`yt-dlp` + 토큰 제공 플러그인 등)를 검토할 것. 붙이기 전에 실제로
  끝까지 받히는지부터 잴 것.
- **음질이 낮고, 서버를 지나는 바이트는 더 많다.** itag 18 의 소리는 유튜브가
  `AUDIO_QUALITY_LOW` 로 매기는 AAC 44.1kHz 다. 360p 영상이 함께 와서 곡당 170–711kbps ——
  소리만 받을 때(128kbps)의 1.3–5.6배다(8곡 실측).
- **youtubei.js 와 YouTube 플레이어 코드에 기댄다.** 유튜브가 플레이어를 바꾸면 youtubei.js
  가 따라가야 한다(패키지 업데이트). `n` 을 풀려고 유튜브의 코드를 서버에서 실행한다 ——
  빈 `node:vm` 컨텍스트와 5초 제한을 걸었지만, `node:vm` 은 완전한 보안 경계가 아니다.
- **가끔 한 곡이 느리게 온다.** 재 본 19곡 중 1곡(`VpaUh_BGqE0`)을 googlevideo 가 한동안
  초당 150–400KB 로 내줬고, 그동안 뒤쪽으로 탐색하면 15초 넘게 첫 바이트가 오지 않았다.
  서버가 한 번 다시 열지만(실측 한 번은 2.2초 만에 받힘), 둘 다 답이 없으면 그 탐색은 실패한다.
- **쇼츠만 든 목록은 100개까지만 보인다(쿠키 방식).** 유튜브가 그런 목록에는 다음 쪽 표를
  주지 않는다(603개·109개짜리 두 목록에서 실측).
- **구글 로그인에서는 목록마다 1,000곡까지만 보인다.** 한 번에 모아 오는 대신 쪽수에 상한을
  두었다(`dataApi.ts` 의 `MAX_PAGES`).
- **쿠키 방식 세션은 빨리 풀릴 수 있다.** 복사한 세션이 15분 만에 풀린 일이 있었다.
  가장 유력한 원인은 구글의 쿠키 교체(rotation) —— 브라우저에 같은 세션이 살아 있으면
  쿠키가 주기적으로 바뀌고, 서버가 든 옛 값은 무효가 된다. yt-dlp 가 권하는 순서:
  **시크릿 창에서 로그인 → 쿠키 복사 → 시크릿 창 닫기.** 그러면 그 세션은 다시 교체되지
  않는다([Exporting YouTube cookies](https://github.com/yt-dlp/yt-dlp/wiki/Extractors#exporting-youtube-cookies)).
- **데이터센터 IP 는 봇 판정을 세게 받는다.** 집 서버(가정용 IP)가 유리하다.
- **쿠키 방식을 쓰면 계정 쿠키가 서버에 평문으로 있다.** 구글 로그인 쪽은 범위
  제한 토큰만 보관한다.
- **구글 로그인은 Testing 상태에서 7일마다 재로그인**이 필요할 수 있다(위 참고).
- **대역폭이 서버를 통과한다.** 동시 청취자가 늘면 그만큼 비용이다.
- **쿠키 방식에는 계정 전환이 없다.** 서버가 쿠키 한 벌을 들고 있어, 바꾸려면 다시
  연결해야 한다. 구글 로그인은 사람마다 따로라 이 문제가 없다.
- **구글 로그인에서는 '나중에 볼 동영상'이 없다.** Data API 에서 제거된 항목이라
  어떤 방법으로도 읽을 수 없다.
- **비공개·연령 제한 영상**은 로그아웃 상태의 MWEB 호출로는 못 받을 수 있다.
