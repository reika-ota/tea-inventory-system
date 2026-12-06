// 最後に飲んだ日・今日のおすすめ（基本設計 5.5・5.6、詳細設計 5）
import { RECOMMEND_WEIGHT_MAX } from '../constants';
import type { Brand, IsoDate, IsoDateTime, LastConsumed, Lot, StockHistory, Uuid } from '../types';
import { daysBetween } from './date';
import { activeLotsOf } from './lots';

/**
 * CONSUME 履歴から、銘柄ごとの最も新しい発生日時を求める。
 * 日時は同じ形式（JST、+09:00 付き）の文字列なので、文字列の比較で新旧が決まる
 */
export function lastConsumedOf(histories: readonly StockHistory[]): LastConsumed[] {
  const latest = new Map<Uuid, IsoDateTime>();
  for (const history of histories) {
    if (history.reason !== 'CONSUME') continue;
    const current = latest.get(history.brandId);
    if (current === undefined || history.occurredAt > current) {
      latest.set(history.brandId, history.occurredAt);
    }
  }
  return [...latest].map(([brandId, consumedAt]) => ({ brandId, consumedAt }));
}

/** 該当銘柄の最後に飲んだ日時を置き換える（なければ追加する）。楽観的更新に使う */
export function recordConsumed(
  lastConsumed: readonly LastConsumed[],
  brandId: Uuid,
  consumedAt: IsoDateTime,
): LastConsumed[] {
  return [...lastConsumed.filter((entry) => entry.brandId !== brandId), { brandId, consumedAt }];
}

/** 最後に飲んだ日（JST の日付）から当日までの日数。飲んだことがなければ null */
export function daysSinceConsumed(consumedAt: IsoDateTime | null, today: IsoDate): number | null {
  if (consumedAt === null) return null;
  // 端末の時計のずれで未来の日時になっても、0日（今日）として扱う
  return Math.max(0, daysBetween(consumedAt.slice(0, 10), today));
}

/** 在庫のある銘柄（削除済みでなく、有効ロットを持つ）。おすすめの候補 */
export function stockedBrands(brands: readonly Brand[], lots: readonly Lot[]): Brand[] {
  return brands.filter((b) => !b.isDeleted && activeLotsOf(lots, b.brandId).length > 0);
}

function consumedAtMap(lastConsumed: readonly LastConsumed[]): Map<Uuid, IsoDateTime> {
  return new Map(lastConsumed.map((entry) => [entry.brandId, entry.consumedAt]));
}

/** 並び順：RECENT＝最近飲んだ順、LONGEST＝しばらく飲んでいない順 */
export type LastConsumedOrder = 'RECENT' | 'LONGEST';

export interface BrandLastConsumed {
  brand: Brand;
  /** 最後に飲んだ日時（飲んだことがなければ null） */
  consumedAt: IsoDateTime | null;
}

/**
 * 在庫のある銘柄を最後に飲んだ日時で並べる。
 * RECENT は新しい順で、飲んだことがない銘柄は最後。LONGEST はその逆で、飲んだことがない銘柄が先頭。
 * 日時が同じ（どちらも飲んだことがない場合を含む）なら銘柄名順
 */
export function brandsByLastConsumed(
  brands: readonly Brand[],
  lots: readonly Lot[],
  lastConsumed: readonly LastConsumed[],
  order: LastConsumedOrder,
): BrandLastConsumed[] {
  const map = consumedAtMap(lastConsumed);
  // 古い順（飲んだことがない＝最も古い）で比べ、RECENT は符号を反転する
  const oldestFirst = (a: IsoDateTime | null, b: IsoDateTime | null): number => {
    if (a === b) return 0;
    if (a === null) return -1;
    if (b === null) return 1;
    return a < b ? -1 : 1;
  };
  const sign = order === 'LONGEST' ? 1 : -1;
  return stockedBrands(brands, lots)
    .map((brand) => ({ brand, consumedAt: map.get(brand.brandId) ?? null }))
    .sort(
      (a, b) =>
        sign * oldestFirst(a.consumedAt, b.consumedAt) ||
        a.brand.name.localeCompare(b.brand.name, 'ja'),
    );
}

// ---- 今日のおすすめ ----

/** 文字列のハッシュ（FNV-1a、32bit） */
function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** 種の文字列から決まる 0 以上 1 未満の擬似乱数（mulberry32 の1回分） */
export function seededRandom(seed: string): number {
  let t = (hashString(seed) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** おすすめの重み＝1＋最後に飲んでからの日数（上限あり）。飲んだことがなければ上限 */
export function recommendWeight(consumedAt: IsoDateTime | null, today: IsoDate): number {
  const days = daysSinceConsumed(consumedAt, today);
  return days === null ? RECOMMEND_WEIGHT_MAX : Math.min(1 + days, RECOMMEND_WEIGHT_MAX);
}

/**
 * 今日のおすすめ。在庫のある銘柄から、しばらく飲んでいないものほど選ばれやすい重み付き抽選で1つ選ぶ。
 * - 乱数の種は当日の日付（rerolls 回目の引き直しは `日付#回数`）。同じ日・同じデータなら同じ結果になる
 * - 引き直しでは直前の銘柄を除いて抽選する（候補が1つならその銘柄のまま）
 * - 候補がなければ null
 */
export function recommendBrand(
  brands: readonly Brand[],
  lots: readonly Lot[],
  lastConsumed: readonly LastConsumed[],
  today: IsoDate,
  rerolls = 0,
): Brand | null {
  const map = consumedAtMap(lastConsumed);
  // 銘柄の並びに左右されないよう、brandId 順にそろえてから抽選する
  const candidates = stockedBrands(brands, lots)
    .sort((a, b) => (a.brandId < b.brandId ? -1 : a.brandId > b.brandId ? 1 : 0))
    .map((brand) => ({
      brand,
      weight: recommendWeight(map.get(brand.brandId) ?? null, today),
    }));

  const draw = (seed: string, exclude: Brand | null): Brand | null => {
    const pool = candidates.filter((c) => c.brand !== exclude);
    if (pool.length === 0) return exclude;
    const total = pool.reduce((sum, c) => sum + c.weight, 0);
    let point = seededRandom(seed) * total;
    for (const c of pool) {
      point -= c.weight;
      if (point < 0) return c.brand;
    }
    return pool[pool.length - 1]?.brand ?? null;
  };

  let picked = draw(today, null);
  for (let i = 1; i <= rerolls; i++) picked = draw(`${today}#${i}`, picked);
  return picked;
}
