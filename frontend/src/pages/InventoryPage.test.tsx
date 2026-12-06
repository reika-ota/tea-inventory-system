import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setFakeApi } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';
import { sampleData } from '../test/sampleData';

vi.mock('../api/useApi', () => import('../test/fakeApi'));

/** 在庫のある銘柄の一覧（表示順の銘柄名。在庫なし枠の行は含まない） */
function brandNames(): string[] {
  return Array.from(document.querySelectorAll('[data-name]'), (el) => el.textContent ?? '');
}

describe('SC-02 在庫一覧', () => {
  beforeEach(() => {
    setFakeApi((action) => {
      if (action === 'getAll') return sampleData;
      throw new Error(action);
    });
  });

  it('在庫のある銘柄を注意が必要な順に表示し、行に残り杯数・残量・期限を出す', async () => {
    renderApp('/');
    expect(await screen.findByText('3銘柄を表示')).toBeDefined();
    expect(brandNames()).toEqual(['アールグレイ', 'JAFTEA', '桂花烏龍茶']);

    // 今日のおすすめのカードにも同じ銘柄が出ることがあるため、一覧の行に限る
    const kei = screen
      .getAllByRole('link', { name: /桂花烏龍茶/ })
      .find((link) => !link.closest('section')) as HTMLElement;
    expect(kei.getAttribute('href')).toBe('/brands/kei');
    expect(kei.textContent).toContain('あと21杯'); // 65.5g ÷ 3g
    expect(kei.textContent).toContain('65.5g');
    expect(kei.textContent).toContain('期限 2099/12/31');
    expect(kei.textContent).toContain('ウーロン茶／キンモクセイ');
  });

  it('注意の件数を表示し、タップで絞り込み・もう一度タップで解除する', async () => {
    renderApp('/');
    const expired = await screen.findByRole('button', { name: /^1s*期限切れ$/ });
    fireEvent.click(expired);
    expect(expired.getAttribute('aria-pressed')).toBe('true');
    expect(brandNames()).toEqual(['アールグレイ']);
    fireEvent.click(expired);
    expect(brandNames()).toHaveLength(3);
  });

  it('ジャンルチップ・形態・検索で絞り込む', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('button', { name: /紅茶 2/ }));
    expect(brandNames()).toEqual(['アールグレイ', 'JAFTEA']);

    fireEvent.click(screen.getByRole('button', { name: 'ティーバッグ' }));
    expect(brandNames()).toEqual(['JAFTEA']);

    fireEvent.click(screen.getByRole('button', { name: /すべて 3/ }));
    fireEvent.click(screen.getByRole('button', { name: 'すべて' }));
    fireEvent.change(screen.getByRole('searchbox', { name: '銘柄名・フレーバーで探す' }), {
      target: { value: 'ベルガ' },
    });
    expect(brandNames()).toEqual(['アールグレイ']);
  });

  it('日本語入力の変換中は入力欄の文字を崩さず、確定してから絞り込む', async () => {
    renderApp('/');
    const input = await screen.findByRole<HTMLInputElement>('searchbox', {
      name: '銘柄名・フレーバーで探す',
    });
    fireEvent.compositionStart(input);
    for (const typing of ['あ', 'あー', 'あーる', 'アール']) {
      fireEvent.change(input, { target: { value: typing } });
      // 変換中は入力した文字がそのまま残り、一覧は絞り込まない
      expect(input.value).toBe(typing);
      expect(brandNames()).toHaveLength(3);
    }
    fireEvent.compositionEnd(input);
    expect(input.value).toBe('アール');
    expect(brandNames()).toEqual(['アールグレイ']);
  });

  it('条件に合う銘柄がなければ案内を表示し、絞り込みを解除できる（検索欄も空にする）', async () => {
    renderApp('/?q=存在しない');
    expect(await screen.findByText('条件に合う銘柄はありません')).toBeDefined();
    const input = screen.getByRole<HTMLInputElement>('searchbox', {
      name: '銘柄名・フレーバーで探す',
    });
    expect(input.value).toBe('存在しない');
    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));
    expect(brandNames()).toHaveLength(3);
    expect(input.value).toBe('');
  });

  it('並び替えを変えられる', async () => {
    renderApp('/');
    fireEvent.change(await screen.findByRole('combobox', { name: '並び替え' }), {
      target: { value: 'servings' },
    });
    expect(brandNames()).toEqual(['JAFTEA', 'アールグレイ', '桂花烏龍茶']);
  });

  it('在庫なしの銘柄を別枠で表示する', async () => {
    renderApp('/');
    expect(await screen.findByText('在庫なし（1）')).toBeDefined();
    expect(screen.getByRole('link', { name: /水仙/ }).getAttribute('href')).toBe('/brands/suisen');
  });

  it('取得できなければエラーを表示し、再読み込みできる', async () => {
    let fail = true;
    setFakeApi(() => {
      if (fail) throw new Error('x');
      return sampleData;
    });
    renderApp('/');
    const retry = await screen.findByRole('button', { name: 'もう一度読み込む' });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText('3銘柄を表示')).toBeDefined();
  });

  it('下部タブで在庫が選択されている', async () => {
    renderApp('/');
    const nav = await screen.findByRole('navigation');
    expect(within(nav).getByRole('link', { name: '在庫' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});

describe('SC-02 今日のおすすめ', () => {
  const stocked = ['アールグレイ', 'JAFTEA', '桂花烏龍茶'];
  const pickName = (region: HTMLElement) =>
    stocked.find((name) => within(region).queryByText(name)) ?? '';

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T09:00:00+09:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('在庫のある銘柄から1つを表示し、タップで銘柄詳細へ', async () => {
    setFakeApi(() => sampleData);
    renderApp('/');
    const region = await screen.findByRole('region', { name: '今日のおすすめ' });
    const name = pickName(region);
    expect(stocked).toContain(name);
    expect(region.textContent).toContain('まだ飲んでいません');
    const link = within(region).getByRole('link');
    const id = sampleData.brands.find((b) => b.name === name)?.brandId;
    expect(link.getAttribute('href')).toBe(`/brands/${id}`);
  });

  it('「ほかのを見る」で別の銘柄に引き直す', async () => {
    setFakeApi(() => sampleData);
    renderApp('/');
    const region = await screen.findByRole('region', { name: '今日のおすすめ' });
    const before = pickName(region);
    fireEvent.click(within(region).getByRole('button', { name: 'ほかのを見る' }));
    expect(pickName(region)).not.toBe(before);
  });

  it('候補が1銘柄なら引き直せない。最後に飲んだ日を表示する', async () => {
    setFakeApi(() => ({
      ...sampleData,
      lots: sampleData.lots.filter((l) => l.brandId === 'kei'),
      lastConsumed: [{ brandId: 'kei', consumedAt: '2026-11-24T21:00:00+09:00' }],
    }));
    renderApp('/');
    const region = await screen.findByRole('region', { name: '今日のおすすめ' });
    expect(pickName(region)).toBe('桂花烏龍茶');
    expect(region.textContent).toContain('最後に飲んだのは12日前');
    expect(
      within(region).getByRole('button', { name: 'ほかのを見る' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('在庫のある銘柄がなければ表示しない', async () => {
    setFakeApi(() => ({ ...sampleData, lots: [] }));
    renderApp('/');
    expect(await screen.findByText('0銘柄を表示')).toBeDefined();
    expect(screen.queryByRole('region', { name: '今日のおすすめ' })).toBeNull();
  });
});
