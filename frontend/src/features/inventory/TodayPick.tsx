// SC-02 上部の今日のおすすめ（UI設計 2.2、基本設計 5.6）
import type { GetAllData, IsoDate } from '@chaicoss/shared';
import { daysSinceConsumed, fillRatio, recommendBrand, stockedBrands } from '@chaicoss/shared';
import AutoAwesome from '@mui/icons-material/AutoAwesome';
import Shuffle from '@mui/icons-material/Shuffle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Paper from '@mui/material/Paper';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TeaCup } from '../../components/TeaCup';
import { formatDaysAgo } from '../../format';
import { FALLBACK_COLOR } from './BrandRow';

/** 最後に飲んだ日の案内 */
function lastConsumedText(days: number | null): string {
  if (days === null) return 'まだ飲んでいません';
  if (days === 0) return '今日飲みました';
  return `最後に飲んだのは${formatDaysAgo(days)}`;
}

const ellipsis = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;

export function TodayPick({ data, today }: { data: GetAllData; today: IsoDate }) {
  // 「ほかのを見る」を押した回数。画面内だけの状態のため、開き直すと当日の銘柄に戻る
  const [rerolls, setRerolls] = useState(0);
  const brand = recommendBrand(data.brands, data.lots, data.lastConsumed, today, rerolls);
  if (!brand) return null;

  const canReroll = stockedBrands(data.brands, data.lots).length > 1;
  const genre = data.genres.find((g) => g.genreId === brand.genreId);
  const meta = [genre?.name, brand.flavors.join('、')].filter(Boolean).join('／');
  const consumedAt =
    data.lastConsumed.find((entry) => entry.brandId === brand.brandId)?.consumedAt ?? null;

  return (
    <Paper
      component="section"
      aria-label="今日のおすすめ"
      variant="outlined"
      sx={{ mx: 2, mt: 1.5, borderRadius: '12px', borderColor: 'divider', overflow: 'hidden' }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pl: 1.5,
          pr: 0.5,
          pt: 0.5,
          bgcolor: 'soft.primary',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            fontSize: 13,
            fontWeight: 700,
            color: 'primary.main',
          }}
        >
          <AutoAwesome sx={{ fontSize: 18 }} aria-hidden />
          今日のおすすめ
        </Box>
        <Button
          size="small"
          startIcon={<Shuffle fontSize="small" />}
          disabled={!canReroll}
          onClick={() => setRerolls((n) => n + 1)}
          sx={{ minHeight: 44 }}
        >
          ほかのを見る
        </Button>
      </Box>
      <ButtonBase
        component={Link}
        to={`/brands/${brand.brandId}`}
        sx={{
          width: '100%',
          display: 'flex',
          gap: 1.5,
          alignItems: 'center',
          justifyContent: 'flex-start',
          textAlign: 'left',
          px: 1.5,
          py: 1.25,
        }}
      >
        <TeaCup color={genre?.color ?? FALLBACK_COLOR} ratio={fillRatio(data.lots, brand)} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ fontWeight: 700, fontSize: 17, ...ellipsis }}>{brand.name}</Box>
          <Box sx={{ fontSize: 12, color: 'text.secondary', ...ellipsis }}>{meta}</Box>
          <Box sx={{ fontSize: 12, color: 'text.secondary' }}>
            {lastConsumedText(daysSinceConsumed(consumedAt, today))}
          </Box>
        </Box>
      </ButtonBase>
    </Paper>
  );
}
