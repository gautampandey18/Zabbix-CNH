import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Box,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { EmptyState } from '@/design-system/EmptyState';
import { UI } from '@/constants';

export interface Column<T> {
  id: string;
  header: string;
  render: (row: T) => ReactNode;
  /** Provide to make the column sortable. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
}

export type SortState = { id: string; dir: 'asc' | 'desc' };

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  initialSort?: SortState;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Accessible table caption (visually hidden). */
  caption: string;
  dense?: boolean;
  /** Force a layout (tests / previews); by default phones get cards, wider screens a table. */
  layout?: 'auto' | 'table' | 'cards';
}

function compareBy<T>(col: Column<T> | undefined, dir: 'asc' | 'desc') {
  const get = col?.sortValue;
  const sign = dir === 'asc' ? 1 : -1;
  return (a: T, b: T) => {
    if (!get) return 0;
    const va = get(a);
    const vb = get(b);
    return va < vb ? -sign : va > vb ? sign : 0;
  };
}

/**
 * Generic, client-side sortable + paginated table used by all list screens.
 * On phones every row becomes a labelled card and sorting moves into a dropdown (column headers are hidden).
 */
export function DataTable<T>({
  rows,
  columns,
  getRowId,
  onRowClick,
  initialSort,
  pageSize = UI.TABLE_PAGE_SIZE,
  emptyTitle = 'No data',
  emptyDescription,
  caption,
  dense = true,
  layout = 'auto',
}: DataTableProps<T>) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const cards = layout === 'cards' || (layout === 'auto' && phone);
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(pageSize);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.id === sort?.id);
    if (!col?.sortValue || !sort) return rows;
    return [...rows].sort(compareBy(col, sort.dir));
  }, [rows, columns, sort]);

  // Rows shrank (filter, live update) → stay on a page that exists.
  const lastPage = Math.max(0, Math.ceil(rows.length / rpp) - 1);
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const pageRows = sorted.slice(page * rpp, page * rpp + rpp);
  const sortable = columns.filter((c) => c.sortValue);
  const toggleSort = (id: string) => {
    setSort((s) => ({ id, dir: s?.id === id && s.dir === 'asc' ? 'desc' : 'asc' }));
    setPage(0);
  };

  if (rows.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;

  const pagination = rows.length > Math.min(...UI.TABLE_PAGE_SIZE_OPTIONS) && (
    <TablePagination
      component="div"
      count={rows.length}
      page={Math.min(page, lastPage)}
      rowsPerPage={rpp}
      rowsPerPageOptions={[...UI.TABLE_PAGE_SIZE_OPTIONS]}
      labelRowsPerPage={cards ? 'Rows' : 'Rows per page'}
      showFirstButton
      showLastButton
      onPageChange={(_e, p) => setPage(p)}
      onRowsPerPageChange={(e) => {
        setRpp(parseInt(e.target.value, 10));
        setPage(0);
      }}
      sx={{
        borderTop: 1,
        borderColor: 'divider',
        '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', px: { xs: 1, sm: 2 } },
      }}
    />
  );

  if (cards) {
    return (
      <>
        {sortable.length > 0 && (
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: 'divider' }}
          >
            <TextField
              select
              size="small"
              label="Sort by"
              value={sort?.id ?? ''}
              sx={{ flex: 1 }}
              onChange={(e) => {
                setSort({ id: e.target.value, dir: sort?.dir ?? 'desc' });
                setPage(0);
              }}
            >
              {sortable.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.header}
                </MenuItem>
              ))}
            </TextField>
            <Tooltip title={sort?.dir === 'asc' ? 'Ascending' : 'Descending'}>
              <span>
                <IconButton
                  aria-label={`Sort ${sort?.dir === 'asc' ? 'descending' : 'ascending'}`}
                  disabled={!sort}
                  onClick={() => sort && setSort({ ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}
                >
                  {sort?.dir === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        )}
        <Box component="ul" aria-label={caption} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {pageRows.map((row) => (
            <Box
              component="li"
              key={getRowId(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              sx={{
                px: 1.5,
                py: 1.25,
                borderBottom: 1,
                borderColor: 'divider',
                cursor: onRowClick ? 'pointer' : 'default',
                '&:hover': onRowClick ? { bgcolor: 'action.hover' } : undefined,
                '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
              }}
            >
              {columns.map((c) => (
                <Stack
                  key={c.id}
                  direction="row"
                  spacing={1.5}
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ py: 0.4, minWidth: 0 }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ flexShrink: 0 }}>
                    {c.header}
                  </Typography>
                  <Box
                    sx={{
                      textAlign: 'right',
                      minWidth: 0,
                      fontSize: 14,
                      overflowWrap: 'anywhere',
                      '& > *': { ml: 'auto' },
                    }}
                  >
                    {c.render(row)}
                  </Box>
                </Stack>
              ))}
            </Box>
          ))}
        </Box>
        {pagination}
      </>
    );
  }

  return (
    <>
      <TableContainer>
        <Table size={dense ? 'small' : 'medium'}>
          <caption style={{ position: 'absolute', left: -10000 }}>{caption}</caption>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell
                  key={c.id}
                  align={c.align}
                  sx={{ width: c.width }}
                  sortDirection={sort?.id === c.id ? sort.dir : false}
                >
                  {c.sortValue ? (
                    <TableSortLabel
                      active={sort?.id === c.id}
                      direction={sort?.id === c.id ? sort.dir : 'asc'}
                      onClick={() => toggleSort(c.id)}
                    >
                      {c.header}
                    </TableSortLabel>
                  ) : (
                    c.header
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.map((row) => (
              <TableRow
                key={getRowId(row)}
                hover={!!onRowClick}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                sx={{ cursor: onRowClick ? 'pointer' : 'default' }}
              >
                {columns.map((c) => (
                  <TableCell key={c.id} align={c.align}>
                    {c.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {pagination}
    </>
  );
}
