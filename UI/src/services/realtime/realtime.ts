import { env } from '@/config/env';
import { tokenProvider } from '@/auth/tokenProvider';
import { RealtimeClient } from '@/services/realtime/RealtimeClient';

/** App-wide singleton. RTK Query streaming endpoints subscribe through it. */
export const realtime = new RealtimeClient({
  url: env.wsUrl,
  getToken: () => tokenProvider.getToken(),
});
