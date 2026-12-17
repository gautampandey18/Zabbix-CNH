import { Box, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { NavLink, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { selectPermissions } from '@/store/tenantSlice';
import { NAV, filterNav } from '@/layout/navigation';
import { BrandMark } from '@/layout/BrandMark';
import { DevTools } from '@/layout/DevTools';

export const SIDEBAR_BG = '#0F2540';

/** Sidebar: brand, navigation filtered by the active tenant's permissions, developer tools (local only). */
export function SideNav({ onNavigate, onClose }: { onNavigate?: () => void; onClose?: () => void }) {
  const granted = useAppSelector(selectPermissions);
  const { pathname } = useLocation();
  const sections = filterNav(NAV, granted);

  // Longest matching prefix wins, so /monitoring doesn't highlight on /monitoring/hosts.
  const allPaths = sections.flatMap((s) => s.items.map((i) => i.to));
  const active = allPaths
    .filter((p) => pathname === p || pathname.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100%', bgcolor: SIDEBAR_BG, color: '#DCE6F2' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 2 }}>
        <BrandMark inverted />
        {onClose && (
          <IconButton
            onClick={onClose}
            aria-label="Close menu"
            sx={{ ml: 'auto', color: '#fff', border: '1px solid rgba(255,255,255,.2)' }}
            size="small"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      <nav aria-label="Main" id="sidenav">
        {sections.map((section) => (
          <List
            key={section.title}
            dense
            subheader={
              <ListSubheader
                component="div"
                sx={{
                  bgcolor: 'transparent',
                  color: 'rgba(220,230,242,.6)',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '.06em',
                  lineHeight: '32px',
                }}
              >
                {section.title.toUpperCase()}
              </ListSubheader>
            }
          >
            {section.items.map((item) => (
              <ListItemButton
                key={item.to}
                component={NavLink}
                to={item.to}
                end
                selected={item.to === active}
                onClick={onNavigate}
                sx={{
                  mx: 1,
                  borderRadius: 1,
                  color: '#DCE6F2',
                  '&:hover': { bgcolor: 'rgba(255,255,255,.06)' },
                  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: '#fff' },
                  '&.Mui-focusVisible': { outline: '2px solid #fff', outlineOffset: -2 },
                }}
              >
                <ListItemIcon sx={{ minWidth: 34, color: 'inherit' }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 14 }} />
              </ListItemButton>
            ))}
          </List>
        ))}
      </nav>
      <Box sx={{ mt: 'auto' }}>
        <DevTools />
      </Box>
    </Box>
  );
}
