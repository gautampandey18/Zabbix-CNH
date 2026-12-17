import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { DataTable, type Column } from '@/design-system/DataTable';

interface Row {
  id: string;
  name: string;
  n: number;
}
const rows: Row[] = Array.from({ length: 23 }, (_, i) => ({
  id: `r${i}`,
  name: `host-${String(i).padStart(2, '0')}`,
  n: i,
}));
const columns: Column<Row>[] = [
  { id: 'name', header: 'Host', render: (r) => r.name, sortValue: (r) => r.name },
  { id: 'n', header: 'Problems', render: (r) => r.n, sortValue: (r) => r.n, align: 'right' },
];

describe('DataTable', () => {
  it('paginates with first / previous / next / last and rows per page', async () => {
    renderWithProviders(
      <DataTable caption="Hosts" rows={rows} columns={columns} getRowId={(r) => r.id} pageSize={10} layout="table" />,
    );
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to last page' }));
    expect(screen.getByText('21–23 of 23')).toBeInTheDocument();
    expect(screen.getByText('host-22')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to first page' }));
    expect(screen.getByText('host-00')).toBeInTheDocument();
  });

  it('sorts when a header is clicked', async () => {
    renderWithProviders(
      <DataTable caption="Hosts" rows={rows} columns={columns} getRowId={(r) => r.id} pageSize={10} layout="table" />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Problems' }));
    await userEvent.click(screen.getByRole('button', { name: 'Problems' }));
    const first = screen.getAllByRole('row')[1];
    expect(within(first).getByText('host-22')).toBeInTheDocument();
  });

  it('renders labelled cards with a sort menu on phones', async () => {
    const onRowClick = jest.fn();
    renderWithProviders(
      <DataTable
        caption="Hosts"
        rows={rows.slice(0, 3)}
        columns={columns}
        getRowId={(r) => r.id}
        onRowClick={onRowClick}
        layout="cards"
        initialSort={{ id: 'n', dir: 'desc' }}
      />,
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Hosts' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText('Problems')).toBeInTheDocument();
    expect(within(items[0]).getByText('host-02')).toBeInTheDocument();
    expect(screen.getByLabelText('Sort by')).toBeInTheDocument();
    await userEvent.click(items[0]);
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
  });

  it('shows the empty state', () => {
    renderWithProviders(
      <DataTable caption="Hosts" rows={[]} columns={columns} getRowId={(r) => r.id} emptyTitle="No hosts" />,
    );
    expect(screen.getByText('No hosts')).toBeInTheDocument();
  });
});
