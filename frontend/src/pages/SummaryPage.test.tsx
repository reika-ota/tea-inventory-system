// SC-06 ジャンル別集計
import type { GetAllData } from '@chaicoss/shared';
import { makeBrand, makeGenre, makeLot } from '@chaicoss/shared/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setFakeApi } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

vi.mock('../api/useApi', () => import('../test/fakeApi'));

const data: GetAllData = {
  genres: [
    makeGenre({ genreId: 'green', name: '緑茶', sortOrder: 2 }),
    makeGenre({ genreId: 'black', name: '紅茶', sortOrder: 1 }),
    makeGenre({ genreId: 'white', name: '白茶', sortOrder: 3 }),
  ],
  colors: [],
  brands: [
    makeBrand({ brandId: 'uba', name: 'ウバ', genreId: 'black' }),
    makeBrand({ brandId: 'jaf', name: 'JAFTEA', genreId: 'black', form: 'BAG', servingAmount: 1 }),
    makeBrand({ brandId: 'uji', name: '宇治', genreId: 'green' }),
    makeBrand({ brandId: 'gone', name: '白牡丹', genreId: 'white' }),
  ],
  lots: [
    makeLot({ brandId: 'uba', remainingQty: 12.5 }),
    makeLot({ brandId: 'uba', remainingQty: 8 }),
    makeLot({ brandId: 'jaf', remainingQty: 5 }),
    makeLot({ brandId: 'uji', remainingQty: 41 }),
    makeLot({ brandId: 'gone', remainingQty: 0, isDepleted: true }),
  ],
  lastConsumed: [],
};

beforeEach(() => setFakeApi(() => data));

/** ジャンルの行（タップで在庫一覧へ移るリンク） */
const genreRow = (name: string) => screen.getByText(name).closest('a') as HTMLElement;

describe('SC-06 ジャンル別集計', () => {
  it('合計：在庫のある銘柄数、茶葉の合計（g）、ティーバッグの合計（個）', async () => {
    renderApp('/summary');
    expect(await screen.findByText('在庫のある銘柄')).toBeDefined();
    const stats = screen.getByText('在庫のある銘柄').parentElement?.parentElement as HTMLElement;
    expect(stats.textContent).toContain('3在庫のある銘柄');
    expect(stats.textContent).toContain('61.5g茶葉の合計'); // 12.5 + 8 + 41
    expect(stats.textContent).toContain('5個ティーバッグの合計');
    // ウバ 20.5g÷3g＝6杯、JAFTEA 5杯、宇治 41g÷3g＝13杯
    expect(stats.textContent).toContain('24杯残り杯数の合計');
  });

  it('全ジャンルを表示順に、銘柄数と形態別の合計を表示する', async () => {
    renderApp('/summary');
    await screen.findByText('ジャンル別');
    const names = screen.getAllByRole('link').map((a) => a.textContent ?? '');
    expect(names.filter((t) => /紅茶|緑茶|白茶/.test(t)).map((t) => t.slice(0, 2))).toEqual([
      '紅茶',
      '緑茶',
      '白茶',
    ]);
    const black = genreRow('紅茶');
    expect(within(black).getByText('2銘柄')).toBeDefined();
    expect(black.textContent).toContain('茶葉 20.5g');
    expect(black.textContent).toContain('ティーバッグ 5個');
  });

  it('在庫のないジャンルは薄く表示し、タップできない', async () => {
    renderApp('/summary');
    await screen.findByText('ジャンル別');
    const white = genreRow('白茶');
    expect(within(white).getByText('在庫なし')).toBeDefined();
    expect(white.getAttribute('aria-disabled')).toBe('true');
  });

  it('ジャンルをタップすると、在庫一覧をそのジャンルで絞り込んで表示する', async () => {
    renderApp('/summary');
    await screen.findByText('ジャンル別');
    fireEvent.click(genreRow('緑茶'));
    expect(await screen.findByText('1銘柄を表示')).toBeDefined();
    expect(screen.getByRole('button', { name: /緑茶 1/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('下部タブで集計が選択されている', async () => {
    renderApp('/summary');
    const nav = await screen.findByRole('navigation');
    expect(within(nav).getByRole('link', { name: '集計' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});

describe('SC-06 最後に飲んだ日', () => {
  const withHistory: GetAllData = {
    ...data,
    lastConsumed: [
      { brandId: 'uba', consumedAt: '2026-11-24T21:00:00+09:00' },
      { brandId: 'uji', consumedAt: '2026-12-06T08:00:00+09:00' },
      { brandId: 'gone', consumedAt: '2026-12-05T08:00:00+09:00' },
    ],
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T09:00:00+09:00'));
    setFakeApi(() => withHistory);
  });
  afterEach(() => vi.useRealTimers());

  /** 一覧の行（銘柄詳細へのリンク）の文字 */
  const rows = () =>
    screen
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('/brands/'))
      .map((a) => a.textContent ?? '');

  it('最近飲んだ順：在庫のある銘柄を新しい順に、飲んだことがない銘柄を最後に表示する', async () => {
    renderApp('/summary');
    await screen.findByText('最後に飲んだ日');
    expect(rows()).toEqual([
      '宇治今日2026/12/06',
      'ウバ12日前2026/11/24',
      'JAFTEAまだ飲んでいません',
    ]);
  });

  it('しばらく飲んでいない順に切り替えられる', async () => {
    renderApp('/summary');
    fireEvent.click(await screen.findByRole('button', { name: 'しばらく飲んでいない順' }));
    expect(rows().map((t) => t.slice(0, 2))).toEqual(['JA', 'ウバ', '宇治']);
  });

  it('6銘柄以上は5件まで表示し、「すべて表示」で全件を表示する', async () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'];
    setFakeApi(() => ({
      ...data,
      brands: many.map((id) => makeBrand({ brandId: id, name: `銘柄${id}`, genreId: 'black' })),
      lots: many.map((id) => makeLot({ lotId: id, brandId: id })),
    }));
    renderApp('/summary');
    await screen.findByText('最後に飲んだ日');
    expect(rows()).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'すべて表示（6銘柄）' }));
    expect(rows()).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: '閉じる' }));
    expect(rows()).toHaveLength(5);
  });
});
