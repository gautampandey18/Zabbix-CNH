import { Suspense, useEffect } from 'react';
import {
  AppBar,
  Box,
  Drawer,
  IconButton,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { Outlet, useLocation } from 'react-router-dom';
import { env } from '@/config/env';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { navOpenSet, themeToggled } from '@/store/uiSlice';
import { SectionLoader } from '@/design-system/LoadingState';
import { RealtimeBridge } from '@/services/realtime/RealtimeBridge';
import { SideNav, SIDEBAR_BG } from '@/layout/SideNav';
import { TenantSwitcher } from '@/layout/TenantSwitcher';
import { ConnectionIndicator } from '@/layout/ConnectionIndicator';
import { UserMenu } from '@/layout/UserMenu';
import { ToastHost } from '@/layout/ToastHost';
import { GlobalSearch } from '@/layout/GlobalSearch';
import { NotificationsBell } from '@/layout/NotificationsBell';
import { SessionExpiredDialog } from '@/layout/SessionExpiredDialog';
import { navLabelFor } from '@/layout/navigation';
import { UI } from '@/constants';

const DRAWER_WIDTH = UI.DRAWER_WIDTH;

/**
 * Layout:
 *  desktop (≥ md): sidebar always visible and fixed; header fixed at the top of the content column
 *  tablet:          sidebar becomes a drawer behind the menu button; one-row header
 *  phone (< sm):    drawer + two-row header (page, status, bell, account / search, tenant)
 */
export function AppShell() {
  const dispatch = useAppDispatch();
  const theme = useTheme();
  const { pathname } = useLocation();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const navOpen = useAppSelector((s) => s.ui.navOpen);
  const mode = useAppSelector((s) => s.ui.themeMode);
  const closeNav = () => dispatch(navOpenSet(false));

  // Navigating closes the phone/tablet drawer.
  useEffect(() => {
    dispatch(navOpenSet(false));
  }, [pathname, dispatch]);

  const menuButton = !isDesktop && (
    <IconButton
      edge="start"
      onClick={() => dispatch(navOpenSet(!navOpen))}
      aria-label="Open menu"
      aria-controls="sidenav"
      aria-expanded={navOpen}
    >
      <MenuIcon />
    </IconButton>
  );
  const themeButton = (
    <Tooltip title={mode === 'light' ? 'Dark mode' : 'Light mode'}>
      <IconButton onClick={() => dispatch(themeToggled())} aria-label="Toggle colour mode">
        {mode === 'light' ? <DarkModeOutlinedIcon /> : <LightModeOutlinedIcon />}
      </IconButton>
    </Tooltip>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <a href="#main" className="skip-link" style={{ position: 'absolute', left: -10000 }}>
        Skip to content
      </a>
      <RealtimeBridge />

      <Box component="nav" aria-label="Sidebar" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isDesktop ? 'permanent' : 'temporary'}
          open={isDesktop || navOpen}
          onClose={closeNav}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              width: isDesktop ? DRAWER_WIDTH : 272,
              boxSizing: 'border-box',
              bgcolor: SIDEBAR_BG,
              borderRight: 0,
            },
          }}
        >
          <SideNav onNavigate={isDesktop ? undefined : closeNav} onClose={isDesktop ? undefined : closeNav} />
        </Drawer>
      </Box>

      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          color="default"
          elevation={0}
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
            boxShadow: '0 4px 12px rgba(15,37,64,.04)',
          }}
        >
          {isPhone ? (
            <Toolbar sx={{ flexDirection: 'column', alignItems: 'stretch', gap: 1, py: 1, px: 1.5, minHeight: 0 }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                {menuButton}
                <Typography fontWeight={600} noWrap sx={{ flex: 1, minWidth: 0 }}>
                  {navLabelFor(pathname) ?? env.appName}
                </Typography>
                <ConnectionIndicator compact />
                <NotificationsBell />
                <UserMenu />
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                <GlobalSearch fullWidth />
                <TenantSwitcher compact />
              </Stack>
            </Toolbar>
          ) : (
            <Toolbar sx={{ gap: 1.5, minHeight: UI.HEADER_HEIGHT }}>
              {menuButton}
              <GlobalSearch />
              <Box sx={{ flex: '1 0 0' }} />
              <TenantSwitcher />
              <ConnectionIndicator />
              {themeButton}
              <NotificationsBell />
              <UserMenu />
            </Toolbar>
          )}
        </AppBar>

        <Box
          component="main"
          id="main"
          tabIndex={-1}
          sx={{ flexGrow: 1, minWidth: 0, p: { xs: 1.5, sm: 2, md: 3 }, outline: 'none' }}
        >
          <Suspense fallback={<SectionLoader rows={6} />}>
            <Outlet />
          </Suspense>
        </Box>
      </Box>

      <ToastHost />
      <SessionExpiredDialog />
    </Box>
  );
}
