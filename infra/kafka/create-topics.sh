#!/usr/bin/env bash
# Creates the platform topics (idempotent). In Azure Event Hubs create the same names as event hubs
# (see docs/07-deployment/AZURE_DEPLOYMENT.md) – Event Hubs does not support topic creation through the Kafka AdminClient.
set -euo pipefail
B=${BOOTSTRAP:-localhost:9092}
K=/opt/kafka/bin/kafka-topics.sh

create() { # name partitions retention.ms
  $K --bootstrap-server "$B" --create --if-not-exists --topic "$1" --partitions "$2" --replication-factor 1 \
     --config retention.ms="$3" >/dev/null
  echo "topic $1 ok"
}

DAY=86400000
create zabbix.events.raw   6  $((7*DAY))
create zabbix.metrics.raw  12 $((1*DAY))
create aiops.problems      6  $((3*DAY))
create aiops.incidents     6  $((7*DAY))
create aiops.rca           3  $((7*DAY))
create aiops.summary       3  $((1*DAY))
create portal.actions      3  $((30*DAY))
