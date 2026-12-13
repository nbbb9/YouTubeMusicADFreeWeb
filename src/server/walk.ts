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

/** runs / simpleText / content / 문자열을 하나로 읽는다. content 는 새 레이아웃(…ViewModel)의 글자다. */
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
  return typeof value.content === 'string' ? value.content : '';
}

/**
 * 그림 주소가 담기는 자리.
 *   thumbnails  옛 렌더러(…Renderer)
 *   sources     새 레이아웃(…ViewModel)
 */
const IMAGE_KEYS = ['thumbnails', 'sources'] as const;

interface ImageSource {
  url: string;
  width?: number;
}

/** 주소가 있는 것만. 새 레이아웃은 아이콘도 sources 에 담는데, 거기엔 url 없이 이름만 있다. */
function readImages(value: unknown): ImageSource[] {
  return Array.isArray(value)
    ? value.filter((item): item is ImageSource => isNode(item) && typeof item.url === 'string')
    : [];
}

/** 가장 큰 썸네일. 목록 화면에서 흐릿해 보이지 않을 만큼은 받아 온다. */
export function readThumbnail(value: unknown): string {
  for (const key of IMAGE_KEYS) {
    const node = findNode(value, candidate => readImages(candidate[key]).length > 0);
    if (node) {
      return readImages(node[key]).sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0].url;
    }
  }
  return '';
}

/**
 * 응답에 어떤 껍데기가 몇 개 들어 있는지. 하나도 못 읽었을 때 로그에 남길 단서다.
 *
 * …ViewModel 도 센다. …Renderer 만 세면 새 레이아웃으로 온 항목이 로그에 안 잡혀
 * "응답이 비어 있다"로 잘못 읽힌다. 이름과 개수뿐이라 제목이나 ID 는 새지 않는다.
 */
export function census(root: unknown, limit = 12): string {
  const counts = new Map<string, number>();
  const visit = (value: unknown, depth: number): void => {
    if (!isNode(value) || depth > 30) {
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (/(Renderer|ViewModel)$/.test(key)) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      visit(child, depth + 1);
    }
  };
  visit(root, 0);

  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([name, count]) => `${name}=${count}`)
    .join(' ');
}
