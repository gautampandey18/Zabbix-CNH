import { createLogger, db, disconnectKafka } from '@zabbix-cnh/server-common';
import { startEngine } from './engine.js';

/*
 * AIOps engine (services mode)
 *   zabbix.events.raw ──▶ enrich → store → correlate ──▶ aiops.problems / aiops.incidents
 *                                          └─ (debounced) RCA ──▶ aiops.rca
 */
const log = createLogger('aiops-engine');

startEngine()
  .then((engine) => {
    const shutdown = async () => {
      log.info('shutting down');
      await engine.stop();
      await disconnectKafka();
      await db()
        .end()
        .catch(() => undefined);
      process.exit(0);
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  })
  .catch((err) => {
    log.error('fatal', { err });
    process.exit(1);
  });
