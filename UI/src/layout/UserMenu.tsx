import { useState } from 'react';
import { Avatar, Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Typography } from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import RuleOutlinedIcon from '@mui/icons-material/RuleOutlined';
import CableOutlinedIcon from '@mui/icons-material/CableOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { useAppAuth } from '@/auth/AuthProvider';
import { useAppSelector } from '@/store/hooks';
import { selectActiveRoles, selectActiveTenant } from '@/store/tenantSlice';
import { ROUTES } from '@/constants';

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

const roleLabel = (r: string) => r.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function UserMenu() {
  const auth = useAppAuth();
  const tenant = useAppSelector(selectActiveTenant);
  const roles = useAppSelector(selectActiveRoles);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const name = auth.profile?.name ?? 'User';
  const close = () => setAnchor(null);

  return (
    <>
      <IconButton
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-label="Account menu"
        aria-haspopup="true"
        aria-expanded={!!anchor}
        size="small"
        title={tenant ? `${name} · ${roles.map(roleLabel).join(', ')} in ${tenant.name}` : name}
      >
        <Avatar sx={{ width: 34, height: 34, fontSize: 14, bgcolor: 'primary.main' }}>{initials(name)}</Avatar>
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ px: 2, py: 1, minWidth: 260 }}>
          <Typography fontWeight={600}>{name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {auth.profile?.email}
          </Typography>
          <Box
            component="dl"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              columnGap: 1.5,
              rowGap: 0.5,
              m: 0,
              mt: 1.25,
              fontSize: 13,
              '& dt': { color: 'text.secondary' },
              '& dd': { m: 0, fontWeight: 600 },
            }}
          >
            <dt>Tenant</dt>
            <dd>{tenant?.name ?? '—'}</dd>
            <dt>Role</dt>
            <dd>{roles.map(roleLabel).join(', ') || '—'}</dd>
            <dt>Sign-in</dt>
            <dd>{auth.method ?? '—'}</dd>
          </Box>
        </Box>
        <Divider />
        <MenuItem component={RouterLink} to={ROUTES.INTEGRATIONS} onClick={close}>
          <ListItemIcon>
            <CableOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Integrations
        </MenuItem>
        <MenuItem component={RouterLink} to={ROUTES.VALIDATION_RULES} onClick={close}>
          <ListItemIcon>
            <RuleOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Validation rules
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            close();
            auth.signOut();
          }}
        >
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
    </>
  );
}
