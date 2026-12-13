/**
 * @jest-environment node
 */
import {runPlayerScript} from '@/server/decipher';

/**
 * 유튜브 플레이어에서 뽑은 해독 스크립트 실행기.
 *
 * 남이 준 코드를 서버에서 돌린다 —— 결과는 받되, 서버의 것은 보여 주지 않는다.
 */
describe('runPlayerScript', () => {
  it('최상위 return 으로 끝나는 스크립트의 결과를 돌려준다 —— youtubei.js 가 주는 모양', () => {
    const result = runPlayerScript('const x = 21;\nreturn {n: String(x * 2)};') as {n: string};
    expect(result.n).toBe('42');
  });

  it('서버의 process 에 닿지 못한다 —— 평범한 {} 를 컨텍스트로 주면 이 길로 샌다', () => {
    expect(runPlayerScript("return this.constructor.constructor('return typeof process')();")).toBe(
      'undefined',
    );
  });

  it('require 도, 서버 전역도 없다', () => {
    expect(runPlayerScript('return [typeof require, typeof process, typeof fetch].join();')).toBe(
      'undefined,undefined,undefined',
    );
  });

  it('무한 루프는 시한에서 끊긴다 —— 서버가 묶이지 않는다', () => {
    expect(() => runPlayerScript('while (true) {}', 50)).toThrow(/timed out/);
  });
});
