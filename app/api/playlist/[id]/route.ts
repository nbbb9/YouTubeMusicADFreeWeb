import {NextResponse} from 'next/server';

import {SignedOutError} from '@/server/library';
import {resolveSource} from '@/server/source';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  {params}: {params: Promise<{id: string}>},
): Promise<NextResponse> {
  const {id} = await params;
  const {source} = await resolveSource(request);
  if (!source) {
    return NextResponse.json(
      {playlistId: id, tracks: [], error: '로그인이 필요합니다.'},
      {status: 401},
    );
  }

  try {
    return NextResponse.json({playlistId: id, tracks: await source.tracks(id), error: ''});
  } catch (error) {
    return NextResponse.json(
      {
        playlistId: id,
        tracks: [],
        error: error instanceof Error ? error.message : '곡 목록을 읽지 못했습니다.',
      },
      /* 화면은 401 일 때만 이유를 그대로 보여 준다(core/youtube/api.ts). 502 는 던진다. */
      {status: error instanceof SignedOutError ? 401 : 502},
    );
  }
}
