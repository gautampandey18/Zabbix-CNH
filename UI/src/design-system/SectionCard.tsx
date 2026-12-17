import { Card, CardContent, CardHeader, Divider } from '@mui/material';
import type { ReactNode } from 'react';

export function SectionCard({
  title,
  action,
  children,
  noPadding,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  noPadding?: boolean;
}) {
  return (
    <Card component="section" aria-label={title} sx={{ height: '100%' }}>
      <CardHeader
        title={title}
        action={action}
        titleTypographyProps={{ variant: 'h3', component: 'h2' }}
        sx={{
          py: 1.5,
          px: { xs: 1.5, sm: 2 },
          flexWrap: 'wrap',
          rowGap: 1.25,
          '& .MuiCardHeader-content': { minWidth: 160 },
          '& .MuiCardHeader-action': { m: 0, alignSelf: 'center', maxWidth: '100%' },
        }}
      />
      <Divider />
      {noPadding ? children : <CardContent>{children}</CardContent>}
    </Card>
  );
}
