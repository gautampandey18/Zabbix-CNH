import { useEffect, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  IconButton,
  List,
  ListItemButton,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import { useNavigate } from 'react-router-dom';
import type { NotificationItem } from '@zabbix-cnh/contracts';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  allNotificationsRead,
  notificationRead,
  notificationsLoaded,
  selectNotifications,
  selectReadSet,
  selectUnreadCount,
} from '@/store/notificationsSlice';
import { useGetNotificationsQuery } from '@/features/platform/api/platformApi';
import { tokens } from '@/theme/theme';
import { formatDateTime } from '@/utils/format';
import { routeTo } from '@/constants';
import type { Severity } from '@/types/domain';

export function notificationLink(n: NotificationItem): string {
  if (n.target.type === 'host') return routeTo.host(n.target.id);
  if (n.target.type === 'rca') return routeTo.rootCause(n.target.id);
  return routeTo.incident(n.target.id);
}

/** Bell with unread count; the panel lists recent problems, incidents and root-cause results (live). */
export function NotificationsBell() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const items = useAppSelector(selectNotifications);
  const read = useAppSelector(selectReadSet);
  const unread = useAppSelector(selectUnreadCount);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { data } = useGetNotificationsQuery();

  useEffect(() => {
    if (data) dispatch(notificationsLoaded(data));
  }, [data, dispatch]);

  const open = (n: NotificationItem) => {
    dispatch(notificationRead(n.id));
    setAnchor(null);
    navigate(notificationLink(n));
  };

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          aria-haspopup="true"
          aria-expanded={!!anchor}
        >
          <Badge color="error" badgeContent={unread} max={9} overlap="circular">
            <NotificationsNoneOutlinedIcon />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: { xs: 'calc(100vw - 24px)', sm: 400 }, maxWidth: 400, mt: 1 } } }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}
        >
          <Typography fontWeight={600} component="h2" fontSize={15}>
            Notifications
          </Typography>
          <Button size="small" disabled={!unread} onClick={() => dispatch(allNotificationsRead())}>
            Mark all as read
          </Button>
        </Stack>
        {items.length ? (
          <List dense disablePadding sx={{ maxHeight: 420, overflow: 'auto' }} aria-label="Notifications">
            {items.map((n) => {
              const isUnread = !read.has(n.id);
              return (
                <ListItemButton
                  key={n.id}
                  onClick={() => open(n)}
                  divider
                  alignItems="flex-start"
                  sx={{ gap: 1.25, py: 1.25, bgcolor: isUnread ? 'action.hover' : undefined }}
                >
                  <Box
                    aria-hidden
                    sx={{
                      flex: '0 0 8px',
                      height: 8,
                      mt: 0.75,
                      borderRadius: '50%',
                      bgcolor: tokens.severity[n.severity as Severity] ?? 'grey.500',
                    }}
                  />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={isUnread ? 600 : 400}>
                      {n.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block" noWrap>
                      {n.subtitle} · {formatDateTime(n.at)}
                    </Typography>
                  </Box>
                </ListItemButton>
              );
            })}
          </List>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
            You’re all caught up.
          </Typography>
        )}
      </Popover>
    </>
  );
}
