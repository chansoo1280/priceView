// 홈 품목 검색의 타입과 일치 규칙

/** 검색 결과 아이템 */
export interface SearchItem {
  id: number;
  /** 화면 언어의 품목 이름 */
  name: string;
  /** 영어 화면에서도 찾을 수 있게 하는 한글 품목·품목군 이름 (스펙 007 FR-09). 한국어 화면은 빈 문자열. */
  altName: string;
  groupSlug: string;
  groupName: string;
}

/** 검색 훅 반환 타입 */
export interface UsePriceSearchReturn {
  query: string;
  setQuery: (q: string) => void;
  filteredItems: SearchItem[];
  isSearching: boolean;
}

const squash = (text: string) => text.replace(/\s/g, "").toLowerCase();

/** 공백·대소문자를 무시하고 이름, 품목군, 한글 이름에서 찾는다. 카탈로그 순서 그대로 최대 8개. */
export function searchItems(items: SearchItem[], query: string): SearchItem[] {
  const needle = squash(query);
  if (!needle) return [];
  return items.filter((i) => squash(`${i.name}${i.groupName}${i.altName}`).includes(needle)).slice(0, 8);
}
