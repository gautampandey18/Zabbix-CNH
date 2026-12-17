import { MenuItem, TextField } from '@mui/material';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectActiveTenantId, selectTenants, tenantChanged } from '@/store/tenantSlice';

/** Hidden when the user belongs to a single tenant. `compact` drops the label (phone header). */
export function TenantSwitcher({ compact = false }: { compact?: boolean }) {
  const dispatch = useAppDispatch();
  const tenants = useAppSelector(selectTenants);
  const activeId = useAppSelector(selectActiveTenantId);

  if (tenants.length <= 1) return null;

  return (
    <TextField
      select
      size="small"
      label={compact ? undefined : 'Tenant'}
      value={activeId ?? ''}
      onChange={(e) => dispatch(tenantChanged(e.target.value))}
      sx={{
        minWidth: compact ? 0 : 200,
        width: compact ? 150 : undefined,
        flexShrink: 0,
        '& .MuiInputBase-root': { bgcolor: 'background.paper', height: compact ? 38 : undefined },
      }}
      inputProps={{ 'data-testid': 'tenant-switcher', 'aria-label': 'Tenant' }}
    >
      {tenants.map((t) => (
        <MenuItem key={t.id} value={t.id}>
          {t.name}
        </MenuItem>
      ))}
    </TextField>
  );
}
