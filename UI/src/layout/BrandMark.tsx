import { Box, Stack, Typography } from '@mui/material';
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined';
import { APP } from '@/constants';

/** Logo + product name (sidebar, sign-in page). */
export function BrandMark({ large = false, inverted = false }: { large?: boolean; inverted?: boolean }) {
  const size = large ? 44 : 34;
  return (
    <Stack direction="row" spacing={1.25} alignItems="center">
      <Box
        sx={{
          width: size,
          height: size,
          borderRadius: 1.5,
          bgcolor: 'primary.main',
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
        }}
      >
        <MonitorHeartOutlinedIcon fontSize={large ? 'medium' : 'small'} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          fontWeight={700}
          fontSize={large ? 20 : 15}
          lineHeight={1.2}
          color={inverted ? '#fff' : 'text.primary'}
          noWrap
        >
          {APP.NAME}
        </Typography>
        <Typography fontSize={large ? 13 : 11} color={inverted ? 'rgba(255,255,255,.7)' : 'text.secondary'} noWrap>
          AIOps portal
        </Typography>
      </Box>
    </Stack>
  );
}
