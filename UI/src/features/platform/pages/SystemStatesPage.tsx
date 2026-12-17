import Grid from '@mui/material/Grid2';
import { Button, Card, CardContent, CardHeader, Chip, Divider, Stack, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TravelExploreOutlinedIcon from '@mui/icons-material/TravelExploreOutlined';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import { EmptyState, ErrorState, PageHeader, SectionLoader } from '@/design-system';
import { useAppDispatch } from '@/store/hooks';
import { failNextRequestSet, sessionExpiredSet, toastShown } from '@/store/uiSlice';
import type { ReactNode } from 'react';

function StateCard({ title, when, children }: { title: string; when: string; children: ReactNode }) {
  return (
    <Card component="section" aria-label={title} sx={{ height: '100%' }}>
      <CardHeader
        title={title}
        subheader={when}
        titleTypographyProps={{ variant: 'h3', component: 'h2' }}
        subheaderTypographyProps={{ variant: 'body2' }}
      />
      <Divider />
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Reference: what users see while loading, on errors, with no data or no access – the components every page uses. */
export default function SystemStatesPage() {
  const dispatch = useAppDispatch();
  return (
    <>
      <PageHeader
        title="System states"
        subtitle="Loading, error, empty and access states shared by every screen"
        breadcrumbs={[{ label: 'Reference' }, { label: 'System states' }]}
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Loading" when="While a request is in flight (skeleton keeps the layout stable)">
            <SectionLoader rows={4} />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Request failed" when="Network error or 5xx – the user can retry">
            <ErrorState
              message="Network error – check your connection."
              onRetry={() => dispatch(toastShown('info', 'Retrying…'))}
            />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Empty" when="The query worked but returned nothing">
            <EmptyState
              title="No problems"
              description="Nothing matches these filters. Clear them to see every active problem."
            />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Forbidden (403)" when="The role in this tenant does not include the feature">
            <EmptyState
              icon={<LockOutlinedIcon fontSize="inherit" />}
              title="You don't have access to this page"
              description="Switch tenant or ask your tenant admin."
            />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Not found (404)" when="Unknown address, or an incident from another tenant">
            <EmptyState icon={<TravelExploreOutlinedIcon fontSize="inherit" />} title="Page not found" />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="No tenant access" when="The account is not assigned to any tenant yet">
            <EmptyState
              icon={<PersonOffOutlinedIcon fontSize="inherit" />}
              title="No tenant access"
              description="Contact your administrator."
            />
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Live stream status" when="Shown in the header; reconnects resume from the last sequence">
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip size="small" variant="outlined" color="success" label="Live" />
              <Chip size="small" variant="outlined" color="warning" label="Reconnecting" />
              <Chip size="small" variant="outlined" color="error" label="Disconnected" />
            </Stack>
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Session expired" when="The API returned 401 or silent renew failed">
            <Typography variant="body2" sx={{ mb: 1.5 }}>
              A dialog asks the user to sign in again; the page and typed text are kept.
            </Typography>
            <Button variant="outlined" onClick={() => dispatch(sessionExpiredSet(true))}>
              Show the dialog
            </Button>
          </StateCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <StateCard title="Failed save" when="A form submit failed – the dialog stays open with the text">
            <Typography variant="body2" sx={{ mb: 1.5 }}>
              Make the next API call fail, then try acknowledging a problem.
            </Typography>
            <Button
              variant="outlined"
              onClick={() => {
                dispatch(failNextRequestSet(true));
                dispatch(toastShown('info', 'The next API call will fail with 503.'));
              }}
            >
              Fail the next API call
            </Button>
          </StateCard>
        </Grid>
      </Grid>
    </>
  );
}
