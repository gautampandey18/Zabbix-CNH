// UI hosting. Static Web Apps is a global service; the resource itself lives in a supported region.
param name string
param tags object
@allowed(['Free', 'Standard'])
param sku string

resource swa 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'stapp-${name}-ui'
  location: 'westeurope'
  tags: tags
  sku: { name: sku, tier: sku }
  properties: { stagingEnvironmentPolicy: 'Enabled', allowConfigFileUpdates: true }
}

output defaultHostname string = swa.properties.defaultHostname
