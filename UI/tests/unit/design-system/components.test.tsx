import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { Severity } from '@/types/domain';
import { ConfidenceBar } from '@/design-system/ConfidenceBar';
import { DataTable, type Column } from '@/design-system/DataTable';
import { ErrorState } from '@/design-system/ErrorState';
import { KpiCard } from '@/design-system/KpiCard';
import { SeverityChip } from '@/design-system/SeverityChip';

describe('SeverityChip', () => {
  it.each([
    [Severity.Disaster, 'Disaster'],
    [Severity.Average, 'Average'],
    [Severity.Information, 'Information'],
  ])('renders a text label for severity %s', (sev, label) => {
    renderWithProviders(<SeverityChip severity={sev} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('KpiCard', () => {
  it('shows value and hint', () => {
    renderWithProviders(<KpiCard label="Hosts down" value={3} hint="last 24h" tone="critical" />);
    expect(screen.getByRole('heading', { name: 'Hosts down' })).toBeInTheDocument();
    expect(screen.getByTestId('kpi-value')).toHaveTextContent('3');
    expect(screen.getByText('last 24h')).toBeInTheDocument();
  });

  it('hides the value while loading', () => {
    renderWithProviders(<KpiCard label="X" value={1} loading />);
    expect(screen.queryByTestId('kpi-value')).not.toBeInTheDocument();
  });

  it('is clickable when onClick is given', async () => {
    const onClick = jest.fn();
    renderWithProviders(<KpiCard label="Problems" value={5} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });
});

describe('ErrorState', () => {
  it('calls retry', async () => {
    const onRetry = jest.fn();
    renderWithProviders(<ErrorState message="Boom" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('ConfidenceBar', () => {
  it('clamps and rounds to a percentage', () => {
    renderWithProviders(<ConfidenceBar value={1.4} />);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});

describe('DataTable', () => {
  type Row = { id: string; name: string; n: number };
  const rows: Row[] = [
    { id: '1', name: 'bravo', n: 2 },
    { id: '2', name: 'alpha', n: 3 },
    { id: '3', name: 'charlie', n: 1 },
  ];
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Name', render: (r) => r.name, sortValue: (r) => r.name },
    { id: 'n', header: 'Count', render: (r) => r.n, sortValue: (r) => r.n },
  ];
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0].textContent);

  it('applies the initial sort and toggles on header click', async () => {
    renderWithProviders(
      <DataTable
        caption="t"
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        initialSort={{ id: 'n', dir: 'desc' }}
      />,
    );
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
    await userEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
    await userEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()).toEqual(['charlie', 'bravo', 'alpha']);
  });

  it('invokes onRowClick with keyboard Enter', async () => {
    const onRowClick = jest.fn();
    renderWithProviders(
      <DataTable caption="t" rows={rows} columns={columns} getRowId={(r) => r.id} onRowClick={onRowClick} />,
    );
    const firstRow = screen.getAllByRole('row')[1];
    firstRow.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });

  it('renders the empty state', () => {
    renderWithProviders(
      <DataTable caption="t" rows={[]} columns={columns} getRowId={(r) => r.id} emptyTitle="Nothing here" />,
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});
