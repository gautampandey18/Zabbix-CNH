import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  Box,
  CircularProgress,
  ClickAwayListener,
  InputAdornment,
  InputBase,
  ListSubheader,
  MenuItem,
  MenuList,
  Paper,
  Popper,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import { sanitizeSearch } from '@zabbix-cnh/contracts';
import { SeverityChip, StatusBadge } from '@/design-system';
import { useAppSelector } from '@/store/hooks';
import { selectActiveTenant } from '@/store/tenantSlice';
import { useSearchQuery } from '@/features/platform/api/platformApi';
import { routeTo, UI } from '@/constants';
import type { Severity } from '@/types/domain';

interface Option {
  key: string;
  group: 'Hosts' | 'Problems' | 'Incidents';
  to: string;
  primary: ReactNode;
  meta: string;
}

/** True when the key press happened while typing somewhere (so "/" is a character, not a shortcut). */
const typingIn = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * Header type-ahead across hosts, active problems and incidents of the active tenant.
 * Keyboard: "/" focuses, ↑ ↓ move, Enter opens, Esc clears.
 */
export function GlobalSearch({ fullWidth = false }: { fullWidth?: boolean }) {
  const navigate = useNavigate();
  const tenant = useAppSelector(selectActiveTenant);
  const listId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Debounce typing → query.
  useEffect(() => {
    const t = setTimeout(() => setQuery(sanitizeSearch(text)), UI.SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  // "/" anywhere focuses the search box.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !typingIn(e.target)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const enabled = query.length >= UI.SEARCH_MIN_LENGTH;
  const { data, isFetching } = useSearchQuery(query, { skip: !enabled });

  const options = useMemo<Option[]>(() => {
    if (!enabled || !data || data.query !== query) return [];
    return [
      ...data.hosts.map<Option>((h) => ({
        key: `h-${h.id}`,
        group: 'Hosts',
        to: routeTo.host(h.id),
        meta: h.ip,
        primary: (
          <>
            <StatusBadge status={h.status} />
            <Typography variant="body2" fontWeight={600} noWrap>
              {h.name}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {h.group}
            </Typography>
          </>
        ),
      })),
      ...data.problems.map<Option>((p) => ({
        key: `p-${p.id}`,
        group: 'Problems',
        to: routeTo.host(p.hostId),
        meta: p.hostName,
        primary: (
          <>
            <SeverityChip severity={p.severity as Severity} />
            <Typography variant="body2" noWrap>
              {p.name}
            </Typography>
          </>
        ),
      })),
      ...data.incidents.map<Option>((i) => ({
        key: `i-${i.id}`,
        group: 'Incidents',
        to: routeTo.incident(i.id),
        meta: i.status,
        primary: (
          <>
            <Typography variant="body2" fontWeight={600}>
              {i.id}
            </Typography>
            <Typography variant="body2" noWrap>
              {i.title}
            </Typography>
          </>
        ),
      })),
    ];
  }, [data, enabled, query]);

  useEffect(() => setActive(-1), [options]);

  const go = (o: Option) => {
    navigate(o.to);
    setOpen(false);
    setText('');
    input.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!options.length) return;
      setOpen(true);
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (e.key === 'Enter') {
      const o = options[active] ?? options[0];
      if (o) go(o);
    } else if (e.key === 'Escape') {
      setText('');
      setOpen(false);
      input.current?.blur();
    }
  };

  const showPanel = open && text.trim().length >= UI.SEARCH_MIN_LENGTH;
  const groups = (['Hosts', 'Problems', 'Incidents'] as const).filter((g) => options.some((o) => o.group === g));

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box ref={anchor} sx={{ position: 'relative', flex: 1, minWidth: 0, maxWidth: fullWidth ? 'none' : 480 }}>
        <InputBase
          inputRef={input}
          value={text}
          onChange={(e) => {
            setText(e.target.value.slice(0, UI.SEARCH_MAX_LENGTH));
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search hosts, problems, incidents"
          fullWidth
          inputProps={{
            role: 'combobox',
            'aria-label': 'Search hosts, problems and incidents',
            'aria-expanded': showPanel,
            'aria-controls': listId,
            'aria-autocomplete': 'list',
            'aria-activedescendant': active >= 0 && options[active] ? `${listId}-${options[active].key}` : undefined,
          }}
          startAdornment={
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          }
          endAdornment={
            isFetching ? (
              <CircularProgress size={16} />
            ) : !fullWidth ? (
              <Box
                component="kbd"
                aria-hidden
                sx={{
                  display: { xs: 'none', md: 'block' },
                  px: 0.75,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 0.5,
                  fontSize: 11,
                  color: 'text.secondary',
                  fontFamily: 'inherit',
                }}
              >
                /
              </Box>
            ) : null
          }
          sx={{
            height: 38,
            px: 1.25,
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            bgcolor: 'background.paper',
            fontSize: 14,
            '&.Mui-focused': { borderColor: 'primary.main', boxShadow: (t) => `0 0 0 1px ${t.palette.primary.main}` },
          }}
        />
        <Popper
          open={showPanel}
          anchorEl={anchor.current}
          placement="bottom-start"
          sx={{ zIndex: (t) => t.zIndex.modal, width: anchor.current?.clientWidth }}
          disablePortal={false}
        >
          <Paper elevation={8} sx={{ mt: 0.75, maxHeight: 440, overflow: 'auto' }}>
            {options.length ? (
              <MenuList id={listId} role="listbox" dense>
                {groups.map((g) => [
                  <ListSubheader key={g} sx={{ lineHeight: '30px', fontSize: 11, letterSpacing: '.04em' }}>
                    {g.toUpperCase()}
                  </ListSubheader>,
                  ...options
                    .filter((o) => o.group === g)
                    .map((o) => {
                      const idx = options.indexOf(o);
                      return (
                        <MenuItem
                          key={o.key}
                          id={`${listId}-${o.key}`}
                          role="option"
                          aria-selected={idx === active}
                          selected={idx === active}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => go(o)}
                          sx={{ gap: 1, minWidth: 0 }}
                        >
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0, flex: 1 }}>
                            {o.primary}
                          </Box>
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ ml: 'auto', pl: 1 }}>
                            {o.meta}
                          </Typography>
                        </MenuItem>
                      );
                    }),
                ])}
              </MenuList>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                {isFetching || !enabled || data?.query !== query
                  ? 'Searching…'
                  : `No hosts, problems or incidents match “${query}” in ${tenant?.name ?? 'this tenant'}.`}
              </Typography>
            )}
          </Paper>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
