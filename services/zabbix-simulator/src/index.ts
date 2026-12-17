import { createLogger } from '@zabbix-cnh/server-common';
import { startSimulator } from './simulator.js';

const log = createLogger('zabbix-simulator');

startSimulator()
  .then((sim) => {
    const stop = () => sim.close().finally(() => process.exit(0));
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
  })
  .catch((err) => {
    log.error('fatal', { err });
    process.exit(1);
  });
