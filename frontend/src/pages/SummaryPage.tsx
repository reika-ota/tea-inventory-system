// SC-06 ジャンル別集計（UI設計 2.6）
import type { GetAllData } from '@chaicoss/shared';
import { sumQty, summarizeByGenre, toJstDate, totalServings } from '@chaicoss/shared';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Paper from '@mui/material/Paper';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAllData } from '../api/queries';
import { LoadError, Loading, SectionTitle } from '../components/QueryStatus';
import { TabLayout } from '../components/TabLayout';
import { LastConsumedList } from '../features/summary/LastConsumedList';
import { formatQty } from '../format';

/** 茶葉の量（g の単位は呼び出し側で付ける） */
const grams = (qty: number) => formatQty(qty, 'LEAF').replace(/g$/, '');

function Stat({ value, unit, label }: { value: ReactNode; unit?: string; label: string }) {
  return (
    <Paper
      variant="outlined"
      sx={{ flex: 1, px: 1.5, py: 1.25, borderRadius: '12px', borderColor: 'divider' }}
    >
      <Box sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
        {value}
        {unit && (
          <Box component="small" sx={{ fontSize: 13, fontWeight: 500, ml: '1px' }}>
            {unit}
          </Box>
        )}
      </Box>
      <Box sx={{ fontSize: 12, color: 'text.secondary' }}>{label}</Box>
    </Paper>
  );
}

export function SummaryPage() {
  const { data, isPending, error, refetch } = useAllData();

  return (
    <TabLayout title="集計">
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <SummaryContent data={data} />
      )}
    </TabLayout>
  );
}

function SummaryContent({ data }: { data: GetAllData }) {
  const rows = summarizeByGenre(data.genres, data.brands, data.lots);
  const brandCount = rows.reduce((total, r) => total + r.brandCount, 0);
  const leafTotal = sumQty(rows.map((r) => r.leafQty));
  const bagTotal = sumQty(rows.map((r) => r.bagQty));
  const servingsTotal = totalServings(data.brands, data.lots);
  const today = toJstDate(new Date());
  // 茶葉の合計は、最大のジャンルを100%とするバーで比べる
  const maxLeaf = Math.max(...rows.map((r) => r.leafQty), 0);

  return (
    <>
      {/* 合計（2列×2段） */}
      <Box
        sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, px: 2, pt: 1.5, pb: 0.5 }}
      >
        <Stat value={brandCount} label="在庫のある銘柄" />
        <Stat value={servingsTotal} unit="杯" label="残り杯数の合計" />
        <Stat value={grams(leafTotal)} unit="g" label="茶葉の合計" />
        <Stat value={bagTotal} unit="個" label="ティーバッグの合計" />
      </Box>

      <SectionTitle>ジャンル別</SectionTitle>
      <Paper square elevation={0} sx={{ borderTop: 1, borderBottom: 1, borderColor: 'divider' }}>
        {rows.map(({ genre, brandCount: count, leafQty, bagQty }) => {
          const hasStock = count > 0;
          return (
            <ButtonBase
              key={genre.genreId}
              // タップすると、在庫一覧をこのジャンルだけで絞り込んで表示する（他の絞り込みは解除）
              component={Link}
              to={`/?genre=${encodeURIComponent(genre.genreId)}`}
              disabled={!hasStock}
              aria-disabled={!hasStock}
              sx={{
                width: '100%',
                // 1段目：色の点・ジャンル名・数量、2段目：バー（ジャンル名の列から右端まで）。
                // バーを数量の列の下まで広げ、数量の文字の長さによらず全行でバーの長さの基準をそろえる
                display: 'grid',
                gridTemplateColumns: '14px minmax(0, 1fr) auto',
                columnGap: 1.5,
                rowGap: 0.75,
                alignItems: 'center',
                justifyItems: 'stretch',
                textAlign: 'left',
                px: 2,
                py: 1.5,
                borderBottom: 1,
                borderColor: 'divider',
                '&:last-of-type': { borderBottom: 0 },
                opacity: hasStock ? 1 : 0.5,
              }}
            >
              <Box
                aria-hidden
                sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: genre.color }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ fontWeight: 700 }}>{genre.name}</Box>
                <Box sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {hasStock ? `${count}銘柄` : '在庫なし'}
                </Box>
              </Box>
              <Box
                sx={{
                  textAlign: 'right',
                  fontSize: 12,
                  color: 'text.secondary',
                  lineHeight: 1.6,
                  whiteSpace: 'nowrap',
                }}
              >
                {leafQty > 0 && (
                  <div>
                    茶葉{' '}
                    <Box component="b" sx={{ color: 'text.primary', fontSize: 15 }}>
                      {grams(leafQty)}
                    </Box>
                    g
                  </div>
                )}
                {bagQty > 0 && (
                  <div>
                    ティーバッグ{' '}
                    <Box component="b" sx={{ color: 'text.primary', fontSize: 15 }}>
                      {bagQty}
                    </Box>
                    個
                  </div>
                )}
              </Box>
              {leafQty > 0 && (
                <Box
                  role="presentation"
                  sx={{
                    gridColumn: '2 / 4',
                    height: 6,
                    borderRadius: '3px',
                    bgcolor: 'background.default',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      height: '100%',
                      width: `${Math.round((leafQty / maxLeaf) * 100)}%`,
                      bgcolor: genre.color,
                    }}
                  />
                </Box>
              )}
            </ButtonBase>
          );
        })}
      </Paper>

      <LastConsumedList data={data} today={today} />
    </>
  );
}
