import { describe, expect, it } from 'vitest';
import { makeBrand, makeLot } from '../test/fixtures';
import type { StockHistory } from '../types';
import {
  brandsByLastConsumed,
  daysSinceConsumed,
  lastConsumedOf,
  recommendBrand,
  recommendWeight,
  recordConsumed,
  seededRandom,
} from './drinking';

function history(overrides: Partial<StockHistory>): StockHistory {
  return {
    historyId: 'h',
    occurredAt: '2026-11-01T10:00:00+09:00',
    userEmail: 'taro@example.com',
    lotId: 'l1',
    brandId: 'b1',
    delta: -3,
    servings: 1,
    qtyAfter: 10,
    reason: 'CONSUME',
    opId: 'op',
    ...overrides,
  };
}

describe('lastConsumedOf', () => {
  it('銘柄ごとに CONSUME の最も新しい日時を返す（他の区分は含めない）', () => {
    const result = lastConsumedOf([
      history({ brandId: 'a', occurredAt: '2026-11-03T08:00:00+09:00' }),
      history({ brandId: 'a', occurredAt: '2026-11-05T08:00:00+09:00' }),
      history({ brandId: 'a', occurredAt: '2026-11-04T08:00:00+09:00' }),
      history({ brandId: 'a', occurredAt: '2026-11-09T08:00:00+09:00', reason: 'DEPLETE' }),
      history({ brandId: 'b', occurredAt: '2026-11-01T08:00:00+09:00' }),
      history({ brandId: 'c', occurredAt: '2026-11-02T08:00:00+09:00', reason: 'IN' }),
    ]);
    expect(result).toEqual([
      { brandId: 'a', consumedAt: '2026-11-05T08:00:00+09:00' },
      { brandId: 'b', consumedAt: '2026-11-01T08:00:00+09:00' },
    ]);
  });
});

describe('recordConsumed', () => {
  it('該当銘柄を置き換え、なければ追加する', () => {
    const list = [{ brandId: 'a', consumedAt: '2026-11-01T08:00:00+09:00' }];
    expect(recordConsumed(list, 'a', '2026-12-01T08:00:00+09:00')).toEqual([
      { brandId: 'a', consumedAt: '2026-12-01T08:00:00+09:00' },
    ]);
    expect(recordConsumed(list, 'b', '2026-12-01T08:00:00+09:00')).toHaveLength(2);
  });
});

describe('daysSinceConsumed', () => {
  it('JST の日付で数える', () => {
    expect(daysSinceConsumed('2026-12-06T23:59:00+09:00', '2026-12-06')).toBe(0);
    expect(daysSinceConsumed('2026-12-05T00:01:00+09:00', '2026-12-06')).toBe(1);
    expect(daysSinceConsumed('2026-11-24T12:00:00+09:00', '2026-12-06')).toBe(12);
  });

  it('飲んだことがなければ null、未来の日時は0', () => {
    expect(daysSinceConsumed(null, '2026-12-06')).toBeNull();
    expect(daysSinceConsumed('2026-12-07T08:00:00+09:00', '2026-12-06')).toBe(0);
  });
});

describe('brandsByLastConsumed', () => {
  const brands = [
    makeBrand({ brandId: 'new', name: 'あ' }),
    makeBrand({ brandId: 'old', name: 'い' }),
    makeBrand({ brandId: 'never2', name: 'お' }),
    makeBrand({ brandId: 'never1', name: 'え' }),
    makeBrand({ brandId: 'empty', name: 'か' }),
    makeBrand({ brandId: 'deleted', name: 'き', isDeleted: true }),
  ];
  const lots = ['new', 'old', 'never1', 'never2', 'deleted'].map((brandId) =>
    makeLot({ lotId: brandId, brandId }),
  );
  const lastConsumed = [
    { brandId: 'new', consumedAt: '2026-12-05T08:00:00+09:00' },
    { brandId: 'old', consumedAt: '2026-11-01T08:00:00+09:00' },
    { brandId: 'empty', consumedAt: '2026-12-06T08:00:00+09:00' },
    { brandId: 'deleted', consumedAt: '2026-12-06T08:00:00+09:00' },
  ];
  const ids = (order: 'RECENT' | 'LONGEST') =>
    brandsByLastConsumed(brands, lots, lastConsumed, order).map((r) => r.brand.brandId);

  it('最近飲んだ順：新しい順、飲んだことがない銘柄は最後（銘柄名順）。在庫なし・削除済みは除く', () => {
    expect(ids('RECENT')).toEqual(['new', 'old', 'never1', 'never2']);
  });

  it('しばらく飲んでいない順：飲んだことがない銘柄が先頭、続いて古い順', () => {
    expect(ids('LONGEST')).toEqual(['never1', 'never2', 'old', 'new']);
  });

  it('飲んだことがない銘柄の consumedAt は null', () => {
    const rows = brandsByLastConsumed(brands, lots, lastConsumed, 'RECENT');
    expect(rows.find((r) => r.brand.brandId === 'never1')?.consumedAt).toBeNull();
  });
});

describe('seededRandom', () => {
  it('同じ種なら同じ値、0以上1未満', () => {
    expect(seededRandom('2026-12-06')).toBe(seededRandom('2026-12-06'));
    expect(seededRandom('2026-12-06')).not.toBe(seededRandom('2026-12-07'));
    for (let i = 0; i < 100; i++) {
      const value = seededRandom(`seed-${i}`);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('recommendWeight', () => {
  it('1＋経過日数（上限31）。飲んだことがなければ31', () => {
    expect(recommendWeight('2026-12-06T08:00:00+09:00', '2026-12-06')).toBe(1);
    expect(recommendWeight('2026-11-24T08:00:00+09:00', '2026-12-06')).toBe(13);
    expect(recommendWeight('2026-01-01T08:00:00+09:00', '2026-12-06')).toBe(31);
    expect(recommendWeight(null, '2026-12-06')).toBe(31);
  });
});

describe('recommendBrand', () => {
  const brands = ['a', 'b', 'c', 'd'].map((brandId) => makeBrand({ brandId, name: brandId }));
  const lots = brands.map((b) => makeLot({ lotId: b.brandId, brandId: b.brandId }));

  it('在庫のある銘柄がなければ null', () => {
    expect(recommendBrand(brands, [], [], '2026-12-06')).toBeNull();
  });

  it('同じ日・同じデータなら、銘柄の並びによらず同じ銘柄', () => {
    const first = recommendBrand(brands, lots, [], '2026-12-06');
    const reversed = recommendBrand([...brands].reverse(), [...lots].reverse(), [], '2026-12-06');
    expect(first).not.toBeNull();
    expect(reversed?.brandId).toBe(first?.brandId);
  });

  it('引き直すと直前と違う銘柄になる', () => {
    for (let rerolls = 1; rerolls <= 10; rerolls++) {
      const before = recommendBrand(brands, lots, [], '2026-12-06', rerolls - 1);
      const after = recommendBrand(brands, lots, [], '2026-12-06', rerolls);
      expect(after?.brandId).not.toBe(before?.brandId);
    }
  });

  it('候補が1つなら引き直しても同じ銘柄', () => {
    expect(recommendBrand(brands, lots.slice(0, 1), [], '2026-12-06', 3)?.brandId).toBe('a');
  });

  it('しばらく飲んでいない銘柄ほど選ばれやすい', () => {
    // a〜c は今日飲んだ（重み1）、d は飲んだことがない（重み31）
    const lastConsumed = ['a', 'b', 'c'].map((brandId) => ({
      brandId,
      consumedAt: '2026-12-06T08:00:00+09:00',
    }));
    const counts = new Map<string, number>();
    for (let day = 1; day <= 28; day++) {
      const today = `2026-02-${String(day).padStart(2, '0')}`;
      const stamped = lastConsumed.map((e) => ({ ...e, consumedAt: `${today}T08:00:00+09:00` }));
      const id = recommendBrand(brands, lots, stamped, today)?.brandId ?? '';
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    expect(counts.get('d') ?? 0).toBeGreaterThan(20);
  });
});
