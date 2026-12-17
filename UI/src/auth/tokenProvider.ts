/**
 * Hook-free access to the current access token for non-React code
 * (RTK Query base query, WebSocket client). The auth provider registers
 * the getter once it is mounted; the session-expired dialog listens for 401s.
 */
type TokenGetter = () => string | null | Promise<string | null>;
type Listener = () => void;

let getter: TokenGetter = () => null;
const listeners = new Set<Listener>();

export const tokenProvider = {
  register(fn: TokenGetter) {
    getter = fn;
  },
  async getToken(): Promise<string | null> {
    return getter();
  },
  /** Subscribe to "the API rejected our token" – returns an unsubscribe function. */
  onUnauthorized(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  notifyUnauthorized() {
    listeners.forEach((l) => l());
  },
};
