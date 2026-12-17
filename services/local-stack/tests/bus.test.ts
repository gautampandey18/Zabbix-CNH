import { InProcessBus } from '../src/bus';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('InProcessBus (local stand-in for Kafka)', () => {
  it('delivers every message to every subscriber of the topic, in publish order', async () => {
    const bus = new InProcessBus();
    const a: string[] = [];
    const b: string[] = [];
    bus.subscribe('t', 'g1', async (_k, v) => {
      await new Promise((r) => setTimeout(r, v === '1' ? 5 : 0));
      a.push(v);
    });
    bus.subscribe('t', 'g2', (_k, v) => {
      b.push(v);
    });
    bus.subscribe('other', 'g3', () => {
      throw new Error('must not receive');
    });
    ['1', '2', '3'].forEach((v) => bus.publish('t', 'tenant', v));
    await new Promise((r) => setTimeout(r, 20));
    expect(a).toEqual(['1', '2', '3']); // the slow first message does not get overtaken
    expect(b).toEqual(['1', '2', '3']);
  });

  it('reports message counts, consumers, groups and pending work (lag)', async () => {
    const bus = new InProcessBus();
    let release!: () => void;
    bus.subscribe('t', 'engine', () => new Promise<void>((r) => (release = r)));
    bus.publish('t', 'k', 'x');
    bus.publish('t', 'k', 'y');
    await tick();
    const s = bus.stats().t;
    expect(s).toMatchObject({ messages: 2, consumers: 1, groups: ['engine'], lag: 2 });
    expect(s.rate).toBeGreaterThan(0);
    release();
    await tick();
    await tick();
    release();
    await tick();
    await tick();
    expect(bus.stats().t.lag).toBe(0);
  });

  it('keeps going after a handler throws and reports the error', async () => {
    const onError = jest.fn();
    const bus = new InProcessBus(onError);
    const seen: string[] = [];
    bus.subscribe('t', 'g', (_k, v) => {
      if (v === 'bad') throw new Error('boom');
      seen.push(v);
    });
    bus.publish('t', 'k', 'bad');
    bus.publish('t', 'k', 'good');
    await new Promise((r) => setTimeout(r, 5));
    expect(seen).toEqual(['good']);
    expect(onError).toHaveBeenCalledWith('t', expect.any(Error));
  });

  it('unsubscribes', async () => {
    const bus = new InProcessBus();
    const seen: string[] = [];
    const off = bus.subscribe('t', 'g', (_k, v) => {
      seen.push(v);
    });
    off();
    bus.publish('t', 'k', 'x');
    await tick();
    expect(seen).toEqual([]);
  });
});
