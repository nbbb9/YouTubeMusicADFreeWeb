import {createStreamResolver} from './stream';
import {youtubePlayer} from './youtubePlayer';

/**
 * 재생 경로 조립 —— 라우트는 이것만 본다.
 *
 * 하나만 만든다. 곡을 틀면 곡 정보 요청과 오디오 요청이 함께 오는데, 둘이 같은 기억을
 * 봐야 유튜브를 한 번만 부른다.
 *
 * 개발 서버(next dev)는 라우트를 처음 컴파일할 때 모듈을 새로 읽는다. 그래서 서버를 띄운 뒤
 * 첫 곡에서는 "[player] 세션을 만듭니다"가 두 번 찍히고 기억도 비어 있다. 두 라우트가 다
 * 컴파일된 뒤에는 같은 것을 본다(실측: 다음 곡의 오디오 요청이 기억에서 18ms).
 */
export const audioStreams = createStreamResolver(youtubePlayer);
