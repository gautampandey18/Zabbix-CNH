import { Autocomplete, TextField } from '@mui/material';
import type { Incident } from '@/types/domain';
import { useGetIncidentsQuery } from '@/features/aiops/api/aiopsApi';

/** Shared selector used by the standalone Correlation and Root-cause screens. */
export function IncidentPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { data = [], isLoading } = useGetIncidentsQuery({ status: 'active' });
  const selected = data.find((i) => i.id === value) ?? null;
  return (
    <Autocomplete<Incident>
      size="small"
      sx={{ minWidth: 360 }}
      loading={isLoading}
      options={data}
      value={selected}
      onChange={(_e, v) => onChange(v?.id ?? null)}
      getOptionLabel={(i) => `${i.id} – ${i.title}`}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      renderInput={(params) => <TextField {...params} label="Incident" />}
    />
  );
}
