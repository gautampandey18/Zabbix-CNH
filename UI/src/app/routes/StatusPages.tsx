import { Button } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TravelExploreOutlinedIcon from '@mui/icons-material/TravelExploreOutlined';
import { EmptyState } from '@/design-system';

export function ForbiddenPage() {
  return (
    <EmptyState
      icon={<LockOutlinedIcon fontSize="inherit" />}
      title="You don't have access to this page"
      description="Your role in the selected tenant does not include this feature. Switch tenant or ask your tenant admin."
      action={
        <Button component={RouterLink} to="/" variant="contained">
          Go to home
        </Button>
      }
    />
  );
}

export function NotFoundPage() {
  return (
    <EmptyState
      icon={<TravelExploreOutlinedIcon fontSize="inherit" />}
      title="Page not found"
      action={
        <Button component={RouterLink} to="/" variant="contained">
          Go to home
        </Button>
      }
    />
  );
}
