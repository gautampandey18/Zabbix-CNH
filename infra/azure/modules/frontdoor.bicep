// Azure Front Door (Standard): one public origin –  /* → UI,  /api/* → API,  /ws* → WebSocket gateway.
// Enable WAF (Premium + policy) for UAT/Prod after load testing.
param name string
param tags object
param uiHost string
param apiHost string
param gatewayHost string

resource profile 'Microsoft.Cdn/profiles@2024-02-01' = {
  name: 'afd-${name}'
  location: 'global'
  tags: tags
  sku: { name: 'Standard_AzureFrontDoor' }
}

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  parent: profile
  name: 'ep-${name}'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

var backends = [
  { key: 'ui', host: uiHost, patterns: ['/*'], cache: true }
  { key: 'api', host: apiHost, patterns: ['/api/*'], cache: false }
  { key: 'ws', host: gatewayHost, patterns: ['/ws', '/ws/*'], cache: false }
]

resource groups 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = [for b in backends: {
  parent: profile
  name: 'og-${b.key}'
  properties: {
    loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 3 }
    healthProbeSettings: b.key == 'api' ? { probePath: '/api/healthz', probeProtocol: 'Https', probeRequestType: 'GET', probeIntervalInSeconds: 60 } : null
  }
}]

resource origins 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = [for (b, i) in backends: {
  parent: groups[i]
  name: 'o-${b.key}'
  properties: { hostName: b.host, originHostHeader: b.host, httpsPort: 443, enabledState: 'Enabled' }
}]

resource routes 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = [for (b, i) in backends: {
  parent: endpoint
  name: 'r-${b.key}'
  dependsOn: [origins[i]]
  properties: {
    originGroup: { id: groups[i].id }
    patternsToMatch: b.patterns
    supportedProtocols: ['Https']
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    cacheConfiguration: b.cache ? { queryStringCachingBehavior: 'IgnoreQueryString' } : null
  }
}]

output endpointHost string = endpoint.properties.hostName
