param name string
param location string
param tags object
param pullPrincipalId string

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: 'acr${name}'
  location: location
  tags: tags
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false }
}

var acrPullRole = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')

resource pull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, pullPrincipalId, acrPullRole)
  scope: acr
  properties: { principalId: pullPrincipalId, roleDefinitionId: acrPullRole, principalType: 'ServicePrincipal' }
}

output loginServer string = acr.properties.loginServer
