import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { TimeRange } from '@/types/domain';
import { UI } from '@/constants';

export function TimeRangeSelect({ value, onChange }: { value: TimeRange; onChange: (r: TimeRange) => void }) {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      onChange={(_e, v: TimeRange | null) => v && onChange(v)}
      aria-label="Time range"
    >
      {UI.TIME_RANGES.map((r) => (
        <ToggleButton key={r} value={r} aria-label={`Last ${r}`}>
          {r}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
