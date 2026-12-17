import { problem } from '@tests/fixtures/problem.fixture';
import { RealtimeClient, type SocketLike } from '@/services/realtime/RealtimeClient';

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  onopen: SocketLike['onopen'] = null;
  onclose: SocketLike['onclose'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onerror: SocketLike['onerror'] = null;
  send(d: string) {
    this.sent.push(JSON.parse(d));
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const sockets: FakeSocket[] = [];
  const client = new RealtimeClient({
    url: 'ws://test/ws',
    getToken: async () => 'tok',
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    random: () => 0.5,
    baseDelayMs: 1000,
  });
  return { client, sockets };
}

async function connect(s: FakeSocket, tenantId = 't1', seq = 0, epoch = 'e1') {
  s.open();
  await flush();
  s.receive({ type: 'ready', tenantId, seq, epoch });
}

describe('RealtimeClient', () => {
  it('authenticates first, subscribes only after ready', async () => {
    const { client, sockets } = setup();
    client.subscribe('problems', jest.fn());
    client.start('t1');
    sockets[0].open();
    await flush();
    expect(sockets[0].sent).toEqual([{ type: 'auth', token: 'tok', tenantId: 't1' }]);
    sockets[0].receive({ type: 'ready', tenantId: 't1', seq: 0, epoch: 'e1' });
    expect(sockets[0].sent[1]).toEqual({ type: 'subscribe', topic: 'problems' });
    expect(client.getStatus()).toBe('open');
  });

  it('routes by topic, drops other tenants and duplicate seqs', async () => {
    const { client, sockets } = setup();
    const onProblem = jest.fn();
    const onRca = jest.fn();
    client.subscribe('problems', onProblem);
    client.subscribe('rca', onRca);
    client.start('t1');
    await connect(sockets[0]);
    sockets[0].receive({ type: 'problem.created', tenantId: 't1', seq: 1, payload: problem() });
    sockets[0].receive({ type: 'problem.created', tenantId: 't1', seq: 1, payload: problem() });
    sockets[0].receive({ type: 'problem.created', tenantId: 't2', seq: 2, payload: problem({ id: 'x' }) });
    sockets[0].receive({ type: 'rca.updated', tenantId: 't1', seq: 2, payload: { incidentId: 'i', candidates: [] } });
    expect(onProblem).toHaveBeenCalledTimes(1);
    expect(onRca).toHaveBeenCalledTimes(1);
  });

  it('resumes after reconnect to the same gateway epoch', async () => {
    jest.useFakeTimers();
    const { client, sockets } = setup();
    client.subscribe('incidents', jest.fn());
    client.start('t1');
    sockets[0].readyState = 1;
    sockets[0].onopen?.({});
    jest.useRealTimers();
    await flush();
    sockets[0].receive({ type: 'ready', tenantId: 't1', seq: 0, epoch: 'e1' });
    sockets[0].receive({ type: 'incident.updated', tenantId: 't1', seq: 5, payload: {} });
    jest.useFakeTimers();
    sockets[0].drop();
    jest.advanceTimersByTime(1000);
    jest.useRealTimers();
    await connect(sockets[1], 't1', 9, 'e1');
    expect(sockets[1].sent).toContainEqual({ type: 'resume', since: 5, epoch: 'e1' });
    client.stop();
  });

  it('asks listeners to refetch when the epoch changed or the gateway says resync', async () => {
    const { client, sockets } = setup();
    const onResync = jest.fn();
    client.onResync(onResync);
    client.start('t1');
    await connect(sockets[0]);
    sockets[0].receive({ type: 'problem.created', tenantId: 't1', seq: 3, payload: problem() });
    sockets[0].receive({ type: 'resync', tenantId: 't1', seq: 40, epoch: 'e1' });
    expect(onResync).toHaveBeenCalledTimes(1);
    client.stop();
  });

  it('re-authenticates on tenant switch', async () => {
    const { client, sockets } = setup();
    client.start('t1');
    await connect(sockets[0]);
    client.setTenant('t2');
    await flush();
    expect(sockets[0].sent.at(-1)).toEqual({ type: 'auth', token: 'tok', tenantId: 't2' });
  });

  it('does not reconnect after 4401 / 4403', () => {
    jest.useFakeTimers();
    const { client, sockets } = setup();
    client.start('t1');
    sockets[0].drop(4403);
    jest.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    expect(client.getStatus()).toBe('closed');
    jest.useRealTimers();
  });

  it('backs off exponentially', () => {
    jest.useFakeTimers();
    const { client, sockets } = setup();
    client.start('t1');
    sockets[0].drop();
    jest.advanceTimersByTime(999);
    expect(sockets).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    sockets[1].drop();
    jest.advanceTimersByTime(1999);
    expect(sockets).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);
    client.stop();
    jest.useRealTimers();
  });
});

describe('RealtimeClient – stale sockets', () => {
  it('ignores a replaced socket closing later (e.g. React StrictMode double start)', async () => {
    const { client, sockets } = setup();
    const statuses: string[] = [];
    client.onStatus((s) => statuses.push(s));
    client.start('t1');
    const stale = sockets[0];
    client.stop();
    client.start('t1');
    const live = sockets[1];
    await connect(live);
    expect(statuses.at(-1)).toBe('open');
    stale.drop(4401); // the gateway closes the never-authenticated old socket
    expect(statuses.at(-1)).toBe('open');
  });
});
