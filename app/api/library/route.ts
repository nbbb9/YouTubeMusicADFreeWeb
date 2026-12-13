import {NextResponse} from 'next/server';

import {resolveSource} from '@/server/source';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const {source} = await resolveSource(request);
  if (!source) {
    return NextResponse.json({error: '로그인이 필요합니다.'}, {status: 401});
  }

  try {
    return NextResponse.json({playlists: await source.playlists()});
  } catch (error) {
    return NextResponse.json(
      {error: error instanceof Error ? error.message : '보관함을 읽지 못했습니다.'},
      {status: 502},
    );
  }
}
