// Zabbix-CNH – one environment (dev | qa | uat | prod) in one resource group.
// Deploy:  az deployment group create -g rg-zabbixcnh-<env> -f infra/azure/main.bicep -p infra/azure/parameters/<env>.bicepparam
// Validate first: az bicep build -f infra/azure/main.bicep  &&  az deployment group what-if ...
targetScope = 'resourceGroup'

@allowed(['dev', 'qa', 'uat', 'prod'])
param environment string
param location string = resourceGroup().location
@description('Short product prefix used in every resource name.')
param prefix string = 'zabbixcnh'
@description('Container image tag to deploy (set by the pipeline).')
param imageTag string = 'latest'

// ---- sizing (overridden per environment in parameters/*.bicepparam) ----
param eventHubsSku string = 'Standard'
param eventHubsCapacity int = 1
param postgresSku string = 'Standard_B1ms'
param postgresTier string = 'Burstable'
param postgresStorageGb int = 32
param postgresHa bool = false
param apiMinReplicas int = 1
param gatewayMinReplicas int = 1
param engineMaxReplicas int = 2
param enableFrontDoor bool = false

// ---- identity / external endpoints ----
param entraTenantId string
param apiAppId string
param zabbixApiUrl string
param allowedOrigins string
@secure()
param postgresAdminPassword string

var name = '${prefix}-${environment}'
var tags = { product: 'Zabbix-CNH', environment: environment, owner: 'YASH-CNH-Zabbix-Support' }

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: { name: name, location: location, tags: tags }
}

module identity 'modules/identity.bicep' = {
  name: 'identity'
  params: { name: name, location: location, tags: tags }
}

module registry 'modules/registry.bicep' = {
  name: 'registry'
  params: { name: replace(name, '-', ''), location: location, tags: tags, pullPrincipalId: identity.outputs.principalId }
}

module eventHubs 'modules/eventhubs.bicep' = {
  name: 'eventhubs'
  params: { name: name, location: location, tags: tags, sku: eventHubsSku, capacity: eventHubsCapacity }
}

module postgres 'modules/postgres.bicep' = {
  name: 'postgres'
  params: {
    name: name
    location: location
    tags: tags
    skuName: postgresSku
    tier: postgresTier
    storageGb: postgresStorageGb
    highAvailability: postgresHa
    adminPassword: postgresAdminPassword
  }
}

module keyVault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  params: {
    name: name
    location: location
    tags: tags
    readerPrincipalId: identity.outputs.principalId
    kafkaConnectionString: eventHubs.outputs.connectionString
    databaseUrl: 'postgres://zcadmin:${postgresAdminPassword}@${postgres.outputs.fqdn}:5432/zabbixcnh?sslmode=require'
  }
}

module apps 'modules/containerapps.bicep' = {
  name: 'containerapps'
  params: {
    name: name
    location: location
    tags: tags
    environment: environment
    logAnalyticsId: monitoring.outputs.logAnalyticsId
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    identityId: identity.outputs.id
    registryServer: registry.outputs.loginServer
    imageTag: imageTag
    keyVaultUri: keyVault.outputs.uri
    kafkaBrokers: '${eventHubs.outputs.namespaceName}.servicebus.windows.net:9093'
    oidcIssuer: 'https://login.microsoftonline.com/${entraTenantId}/v2.0'
    oidcJwksUri: 'https://login.microsoftonline.com/${entraTenantId}/discovery/v2.0/keys'
    oidcAudience: 'api://${apiAppId}'
    zabbixApiUrl: zabbixApiUrl
    allowedOrigins: allowedOrigins
    apiMinReplicas: apiMinReplicas
    gatewayMinReplicas: gatewayMinReplicas
    engineMaxReplicas: engineMaxReplicas
  }
}

module ui 'modules/staticwebapp.bicep' = {
  name: 'ui'
  params: { name: name, tags: tags, sku: environment == 'prod' ? 'Standard' : 'Free' }
}

module frontDoor 'modules/frontdoor.bicep' = if (enableFrontDoor) {
  name: 'frontdoor'
  params: {
    name: name
    tags: tags
    uiHost: ui.outputs.defaultHostname
    apiHost: apps.outputs.apiFqdn
    gatewayHost: apps.outputs.gatewayFqdn
  }
}

output uiUrl string = enableFrontDoor ? 'https://${frontDoor.outputs.endpointHost}' : 'https://${ui.outputs.defaultHostname}'
output apiUrl string = 'https://${apps.outputs.apiFqdn}'
output gatewayUrl string = 'wss://${apps.outputs.gatewayFqdn}/ws'
output registry string = registry.outputs.loginServer
output keyVaultUri string = keyVault.outputs.uri
