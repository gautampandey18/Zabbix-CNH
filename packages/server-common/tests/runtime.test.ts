import { AsyncLock, isLocalRuntime, localRuntime, registerLocalRuntime } from '../src/runtime';
import { likePattern } from '../src/repo';

describe('AsyncLock', () => {
  it('runs critical sections one at a time, in order', async () => {
    const lock = new AsyncLock();
    const log: string[] = [];
    const job = async (name: string, ms: number) => {
      const release = await lock.acquire();
      log.push(`${name}:start`);
      await new Promise((r) => setTimeout(r, ms));
      log.push(`${name}:end`);
      release();
    };
    await Promise.all([job('a', 10), job('b', 0), job('c', 0)]);
    expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end']);
  });
});

describe('local runtime registry', () => {
  const original = process.env.RUNTIME_MODE;
  afterEach(() => {
    process.env.RUNTIME_MODE = original;
    globalThis.__zabbixCnhLocal = undefined;
  });

  it('is off unless RUNTIME_MODE=local', () => {
    delete process.env.RUNTIME_MODE;
    expect(isLocalRuntime()).toBe(false);
    process.env.RUNTIME_MODE = 'local';
    expect(isLocalRuntime()).toBe(true);
  });

  it('explains how to start the stack when nothing is registered', () => {
    expect(() => localRuntime()).toThrow(/npm run dev/);
    const rt = {
      db: { query: jest.fn(), close: jest.fn() },
      bus: { publish: jest.fn(), subscribe: jest.fn(), stats: jest.fn() },
      startedAt: 1,
    };
    registerLocalRuntime(rt);
    expect(localRuntime()).toBe(rt);
  });
});

describe('likePattern', () => {
  it('matches user text literally inside ILIKE', () => {
    expect(likePattern('erp')).toBe('%erp%');
    expect(likePattern('100%_a\\b')).toBe('%100\\%\\_a\\\\b%');
  });
});
