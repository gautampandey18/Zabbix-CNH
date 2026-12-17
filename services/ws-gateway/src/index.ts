import { createLogger } from '@zabbix-cnh/server-common';
import { startGateway } from './gateway.js';

const log = createLogger('ws-gateway');

startGateway()
  .then((gw) => {
    const shutdown = () => gw.close().finally(() => process.exit(0));
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  })
  .catch((err) => {
    log.error('fatal', { err });
    process.exit(1);
  });
