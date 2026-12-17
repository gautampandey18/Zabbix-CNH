// Key Vault (RBAC) holding runtime secrets; the apps' managed identity can read them.
// The Zabbix API token is added manually / by the security team: secret name "zabbix-api-token".
param name string
param location string
param tags object
param readerPrincipalId string
@secure()
param kafkaConnectionString string
@secure()
param databaseUrl string

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'kv-${take(replace(name, '-', ''), 21)}'
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    enablePurgeProtection: true
  }
}

resource kafkaSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'kafka-connection-string'
  properties: { value: kafkaConnectionString }
}

resource dbSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: kv
  name: 'database-url'
  properties: { value: databaseUrl }
}

var secretsUserRole = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')

resource reader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, readerPrincipalId, secretsUserRole)
  scope: kv
  properties: { principalId: readerPrincipalId, roleDefinitionId: secretsUserRole, principalType: 'ServicePrincipal' }
}

output uri string = kv.properties.vaultUri
