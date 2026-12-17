import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import ValidationRulesPage from '@/features/platform/pages/ValidationRulesPage';
import SystemStatesPage from '@/features/platform/pages/SystemStatesPage';

describe('Reference pages', () => {
  it('lists the real validation messages from contracts', () => {
    renderWithProviders(<ValidationRulesPage />);
    expect(screen.getByText('Enter at least 5 characters so the team knows what is happening.')).toBeInTheDocument();
    expect(screen.getByText('Describe the fix in at least 20 characters.')).toBeInTheDocument();
    expect(screen.getByText('Resolved more than 7 days ago – create a new incident instead.')).toBeInTheDocument();
  });

  it('system states page can open the session-expired dialog state', async () => {
    const { store } = renderWithProviders(<SystemStatesPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Show the dialog' }));
    expect(store.getState().ui.sessionExpired).toBe(true);
  });
});
