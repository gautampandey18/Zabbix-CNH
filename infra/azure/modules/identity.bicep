// User-assigned identity used by all container apps (ACR pull + Key Vault secrets).
param name string
param location string
param tags object

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-${name}'
  location: location
  tags: tags
}

output id string = uami.id
output principalId string = uami.properties.principalId
