// Kafka-compatible Event Hubs namespace + one event hub per topic (docs/03-architecture/KAFKA.md).
param name string
param location string
param tags object
@allowed(['Standard', 'Premium'])
param sku string
param capacity int

var topics = [
  { name: 'zabbix.events.raw', partitions: 6, retentionHours: 168 }
  { name: 'zabbix.metrics.raw', partitions: 12, retentionHours: 24 }
  { name: 'aiops.problems', partitions: 6, retentionHours: 72 }
  { name: 'aiops.incidents', partitions: 6, retentionHours: 168 }
  { name: 'aiops.rca', partitions: 3, retentionHours: 168 }
  { name: 'aiops.summary', partitions: 3, retentionHours: 24 }
  { name: 'portal.actions', partitions: 3, retentionHours: 168 }
]

resource ns 'Microsoft.EventHub/namespaces@2024-01-01' = {
  name: 'evhns-${name}'
  location: location
  tags: tags
  sku: { name: sku, tier: sku, capacity: capacity }
  properties: { kafkaEnabled: true, minimumTlsVersion: '1.2' }
}

resource hubs 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' = [for t in topics: {
  parent: ns
  name: t.name
  properties: {
    partitionCount: t.partitions
    retentionDescription: { cleanupPolicy: 'Delete', retentionTimeInHours: t.retentionHours }
  }
}]

resource appRule 'Microsoft.EventHub/namespaces/authorizationRules@2024-01-01' = {
  parent: ns
  name: 'zabbix-cnh-apps'
  properties: { rights: ['Listen', 'Send'] }
}

output namespaceName string = ns.name
#disable-next-line outputs-should-not-contain-secrets
output connectionString string = appRule.listKeys().primaryConnectionString
