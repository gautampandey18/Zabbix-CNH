import reducer, {
  failNextRequestSet,
  navOpenSet,
  sessionExpiredSet,
  toastShown,
  toastDismissed,
} from '@/store/uiSlice';

describe('uiSlice', () => {
  it('keeps only the newest few toasts so a burst of live alerts cannot queue minutes of them', () => {
    let s = reducer(undefined, { type: 'init' });
    for (let i = 0; i < 6; i++) s = reducer(s, toastShown('warning', `alert ${i}`));
    expect(s.toasts.map((t) => t.message)).toEqual(['alert 3', 'alert 4', 'alert 5']);
    s = reducer(s, toastDismissed(s.toasts[0].id));
    expect(s.toasts).toHaveLength(2);
  });

  it('tracks drawer, session-expired and simulated-failure flags', () => {
    let s = reducer(undefined, navOpenSet(true));
    expect(s.navOpen).toBe(true);
    s = reducer(s, sessionExpiredSet(true));
    s = reducer(s, failNextRequestSet(true));
    expect(s).toMatchObject({ sessionExpired: true, failNextRequest: true });
  });
});
