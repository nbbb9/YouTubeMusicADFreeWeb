import {subtitleOf} from '@/features/player/subtitle';

/** 전체 플레이어와 미니 플레이어의 "제목 아래 한 줄" 규칙. */
describe('subtitleOf', () => {
  it('실패했으면 준비 중이든 아니든 실패를 먼저 말한다', () => {
    expect(subtitleOf({error: '재생 불가', isLoading: true})).toBe('error');
    expect(subtitleOf({error: '재생 불가', isLoading: false})).toBe('error');
  });

  it('실패가 없고 준비 중이면 준비 중', () => {
    expect(subtitleOf({error: '', isLoading: true})).toBe('loading');
  });

  it('둘 다 아니면 아티스트', () => {
    expect(subtitleOf({error: '', isLoading: false})).toBe('artist');
  });
});
