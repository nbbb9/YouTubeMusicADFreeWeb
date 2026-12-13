/**
 * 응답 속을 뒤지는 도구.
 *
 * 유튜브의 InnerTube 응답은 같은 값이라도 감싸는 껍데기가 수시로 바뀐다.
 * 경로를 박아 두면 유튜브가 레이아웃을 손볼 때마다 조용히 빈 화면이 된다.
 * 그래서 **구조로 찾는다** —— 앱 버전의 브릿지도 같은 방식이었다.
 */

export type Node = Record<string, unknown>;

export function isNode(value: unknown): value is Node {
  return !!value && typeof value === 'object';
}

/** 조건에 맞는 첫 노드. 깊이 제한을 둬 순환·거대 응답에서 멈춘다. */
export function findNode(
  root: unknown,
  match: (node: Node) => boolean,
  depth = 0,
): Node | undefined {
  if (!isNode(root) || depth > 18) {
    return undefined;
  }
  if (!Array.isArray(root) && match(root)) {
    return root;
  }
  for (const value of Object.values(root)) {
    const found = findNode(value, match, depth + 1);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/** 조건에 맞는 모든 노드. 찾으면 그 아래로는 내려가지 않는다(중첩 중복 방지). */
export function collectNodes(
  root: unknown,
  match: (node: Node) => boolean,
  out: Node[] = [],
  depth = 0,
): Node[] {
  if (!isNode(root) || depth > 18) {
    return out;
  }
  if (!Array.isArray(root) && match(root)) {
    out.push(root);
    return out;
  }
  for (const value of Object.values(root)) {
    collectNodes(value, match, out, depth + 1);
  }
  return out;
}

/** runs / simpleText / 문자열을 하나로 읽는다. */
export function readText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (!isNode(value)) {
    return '';
  }
  if (typeof value.simpleText === 'string') {
    return value.simpleText;
  }
  const runs = value.runs;
  if (Array.isArray(runs)) {
    return runs.map(run => (isNode(run) && typeof run.text === 'string' ? run.text : '')).join('');
  }
  return '';
}

/** 가장 큰 썸네일. 목록 화면에서 흐릿해 보이지 않을 만큼은 받아 온다. */
export function readThumbnail(value: unknown): string {
  const node = findNode(value, candidate => Array.isArray(candidate.thumbnails));
  const list = (node?.thumbnails ?? []) as Array<{url?: string; width?: number}>;
  const best = list
    .filter(item => typeof item.url === 'string')
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  return best?.url ?? '';
}
