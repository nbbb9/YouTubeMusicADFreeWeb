import {NextResponse} from 'next/server';

import {audioStreams} from '@/server/playback';
import {UnplayableError} from '@/server/stream';

export const dynamic = 'force-dynamic';

/**
 * 곡 하나의 정보.
 *
 * 스트림 주소는 **내보내지 않는다.** 그 주소는 서버 IP 에 묶여 있어 브라우저가
 * 직접 받으면 403 이고, 외부로 흘리면 남이 우리 서버 몫의 대역폭을 쓴다.
 * 브라우저는 /api/audio/<videoId> 만 본다.
 */
export async function GET(
  _request: Request,
  {params}: {params: Promise<{videoId: string}>},
): Promise<NextResponse> {
  const {videoId} = await params;

  try {
    const stream = await audioStreams.resolve(videoId);
    return NextResponse.json({
      videoId: stream.videoId,
      title: stream.title,
      artist: stream.artist,
      coverUrl: stream.coverUrl,
      durationSeconds: stream.durationSeconds,
    });
  } catch (error) {
    if (error instanceof UnplayableError) {
      return NextResponse.json({error: error.message, status: error.status}, {status: 422});
    }
    return NextResponse.json(
      {error: error instanceof Error ? error.message : '곡 정보를 읽지 못했습니다.'},
      {status: 502},
    );
  }
}
