// SC-06 の最後に飲んだ日の一覧（UI設計 2.6、基本設計 5.5）
import type { GetAllData, IsoDate, LastConsumedOrder } from '@chaicoss/shared';
import { brandsByLastConsumed, daysSinceConsumed } from '@chaicoss/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Paper from '@mui/material/Paper';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionTitle } from '../../components/QueryStatus';
import { formatDate, formatDaysAgo } from '../../format';
import { FALLBACK_COLOR } from '../inventory/BrandRow';

/** 初期に表示する件数 */
const INITIAL_ROWS = 5;

const ORDER_OPTIONS: readonly { value: LastConsumedOrder; label: string }[] = [
  { value: 'RECENT', label: '最近飲んだ順' },
  { value: 'LONGEST', label: 'しばらく飲んでいない順' },
];

export function LastConsumedList({ data, today }: { data: GetAllData; today: IsoDate }) {
  const [order, setOrder] = useState<LastConsumedOrder>('RECENT');
  const [expanded, setExpanded] = useState(false);
  const rows = brandsByLastConsumed(data.brands, data.lots, data.lastConsumed, order);
  const visible = expanded ? rows : rows.slice(0, INITIAL_ROWS);
  const colorOf = (genreId: string) =>
    data.genres.find((g) => g.genreId === genreId)?.color ?? FALLBACK_COLOR;

  return (
    <>
      <SectionTitle>最後に飲んだ日</SectionTitle>
      <Box sx={{ px: 2, pb: 1 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="並び順"
          value={order}
          onChange={(_e, value: LastConsumedOrder | null) => value && setOrder(value)}
          sx={{ bgcolor: 'background.paper' }}
        >
          {ORDER_OPTIONS.map((option) => (
            <ToggleButton
              key={option.value}
              value={option.value}
              sx={{
                py: 0.5,
                px: 1.25,
                fontSize: 13,
                '&.Mui-selected': {
                  bgcolor: 'soft.primary',
                  color: 'primary.main',
                  fontWeight: 700,
                },
              }}
            >
              {option.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
      <Paper square elevation={0} sx={{ borderTop: 1, borderBottom: 1, borderColor: 'divider' }}>
        {rows.length === 0 ? (
          <Box sx={{ py: 3.5, textAlign: 'center', color: 'text.secondary', fontSize: 14 }}>
            在庫のある銘柄はありません
          </Box>
        ) : (
          visible.map(({ brand, consumedAt }) => {
            const days = daysSinceConsumed(consumedAt, today);
            return (
              <ButtonBase
                key={brand.brandId}
                component={Link}
                to={`/brands/${brand.brandId}`}
                sx={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 1.5,
                  textAlign: 'left',
                  px: 2,
                  py: 1.25,
                  minHeight: 48,
                  borderBottom: 1,
                  borderColor: 'divider',
                  '&:last-of-type': { borderBottom: 0 },
                }}
              >
                <Box
                  aria-hidden
                  sx={{
                    flex: 'none',
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    bgcolor: colorOf(brand.genreId),
                  }}
                />
                <Box
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {brand.name}
                </Box>
                <Box
                  sx={{ flex: 'none', textAlign: 'right', fontSize: 12, color: 'text.secondary' }}
                >
                  {consumedAt === null || days === null ? (
                    'まだ飲んでいません'
                  ) : (
                    <>
                      <Box component="b" sx={{ fontSize: 15, color: 'text.primary', mr: 0.75 }}>
                        {formatDaysAgo(days)}
                      </Box>
                      {formatDate(consumedAt.slice(0, 10))}
                    </>
                  )}
                </Box>
              </ButtonBase>
            );
          })
        )}
      </Paper>
      {rows.length > INITIAL_ROWS && (
        <Box sx={{ textAlign: 'center', pt: 0.5 }}>
          <Button onClick={() => setExpanded((v) => !v)} sx={{ minHeight: 44 }}>
            {expanded ? '閉じる' : `すべて表示（${rows.length}銘柄）`}
          </Button>
        </Box>
      )}
    </>
  );
}
