// Container Apps environment + API (6200), WebSocket gateway (6300) and AIOps engine (no ingress).
param name string
param location string
param tags object
param environment string
param logAnalyticsId string
param appInsightsConnectionString string
param identityId string
param registryServer string
param imageTag string
param keyVaultUri string
param kafkaBrokers string
param oidcIssuer string
param oidcJwksUri string
param oidcAudience string
param zabbixApiUrl string
param allowedOrigins string
param apiMinReplicas int
param gatewayMinReplicas int
param engineMaxReplicas int

resource cae 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-${name}'
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: reference(logAnalyticsId, '2023-09-01').customerId
        sharedKey: listKeys(logAnalyticsId, '2023-09-01').primarySharedKey
      }
    }
  }
}

var secrets = [
  { name: 'kafka-connection-string', keyVaultUrl: '${keyVaultUri}secrets/kafka-connection-string', identity: identityId }
  { name: 'database-url', keyVaultUrl: '${keyVaultUri}secrets/database-url', identity: identityId }
  { name: 'zabbix-api-token', keyVaultUrl: '${keyVaultUri}secrets/zabbix-api-token', identity: identityId }
]

var commonEnv = [
  { name: 'NODE_ENV', value: 'production' }
  { name: 'APP_ENV', value: environment }
  { name: 'AUTH_MODE', value: 'oidc' }
  { name: 'OIDC_ISSUER', value: oidcIssuer }
  { name: 'OIDC_JWKS_URI', value: oidcJwksUri }
  { name: 'OIDC_AUDIENCE', value: oidcAudience }
  { name: 'DATABASE_URL', secretRef: 'database-url' }
  { name: 'KAFKA_BROKERS', value: kafkaBrokers }
  { name: 'KAFKA_SSL', value: 'true' }
  { name: 'KAFKA_SASL_MECHANISM', value: 'plain' }
  { name: 'KAFKA_SASL_USERNAME', value: '$ConnectionString' }
  { name: 'KAFKA_SASL_PASSWORD', secretRef: 'kafka-connection-string' }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
  { name: 'LOG_LEVEL', value: environment == 'prod' ? 'info' : 'debug' }
]

var identityBlock = { type: 'UserAssigned', userAssignedIdentities: { '${identityId}': {} } }
var registries = [{ server: registryServer, identity: identityId }]

resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-${name}-api'
  location: location
  tags: tags
  identity: identityBlock
  properties: {
    managedEnvironmentId: cae.id
    configuration: {
      ingress: { external: true, targetPort: 6200, transport: 'http' }
      registries: registries
      secrets: secrets
    }
    template: {
      containers: [{
        name: 'api'
        image: '${registryServer}/zabbix-cnh-api:${imageTag}'
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: concat(commonEnv, [
          { name: 'PORT', value: '6200' }
          { name: 'ZABBIX_API_URL', value: zabbixApiUrl }
          { name: 'ZABBIX_API_TOKEN', secretRef: 'zabbix-api-token' }
        ])
        probes: [{ type: 'Liveness', httpGet: { path: '/api/healthz', port: 6200 }, periodSeconds: 30 }]
      }]
      scale: { minReplicas: apiMinReplicas, maxReplicas: 10, rules: [{ name: 'http', http: { metadata: { concurrentRequests: '50' } } }] }
    }
  }
}

resource gateway 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-${name}-ws'
  location: location
  tags: tags
  identity: identityBlock
  properties: {
    managedEnvironmentId: cae.id
    configuration: {
      ingress: { external: true, targetPort: 6300, transport: 'http' } // WebSockets are supported on HTTP ingress
      registries: registries
      secrets: secrets
    }
    template: {
      containers: [{
        name: 'ws-gateway'
        image: '${registryServer}/zabbix-cnh-ws-gateway:${imageTag}'
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: concat(commonEnv, [
          { name: 'WS_PORT', value: '6300' }
          { name: 'ALLOWED_ORIGINS', value: allowedOrigins }
        ])
      }]
      scale: { minReplicas: gatewayMinReplicas, maxReplicas: 6, rules: [{ name: 'connections', http: { metadata: { concurrentRequests: '500' } } }] }
    }
  }
}

resource engine 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-${name}-engine'
  location: location
  tags: tags
  identity: identityBlock
  properties: {
    managedEnvironmentId: cae.id
    configuration: { registries: registries, secrets: secrets }
    template: {
      containers: [{
        name: 'aiops-engine'
        image: '${registryServer}/zabbix-cnh-aiops-engine:${imageTag}'
        resources: { cpu: json('1.0'), memory: '2Gi' }
        env: commonEnv
      }]
      // ≤ partitions of zabbix.events.raw (6). Add a KEDA Kafka scaler on consumer lag for production tuning.
      scale: { minReplicas: 1, maxReplicas: engineMaxReplicas }
    }
  }
}

output apiFqdn string = api.properties.configuration.ingress.fqdn
output gatewayFqdn string = gateway.properties.configuration.ingress.fqdn
