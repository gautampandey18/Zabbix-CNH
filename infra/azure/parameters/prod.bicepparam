// Zabbix-CNH – PROD environment. Secrets come from the pipeline / Key Vault, never from this file.
using '../main.bicep'

param environment = 'prod'
param location = 'westeurope' // confirm the region with CNH (data residency)

param eventHubsSku = 'Premium'
param eventHubsCapacity = 1
param postgresSku = 'Standard_D4ds_v5'
param postgresTier = 'GeneralPurpose'
param postgresStorageGb = 256
param postgresHa = true
param apiMinReplicas = 3
param gatewayMinReplicas = 2
param engineMaxReplicas = 6
param enableFrontDoor = true

param entraTenantId = '<entra-tenant-id>'
param apiAppId = '<zabbix-cnh-api-prod-app-id>'
param zabbixApiUrl = 'https://<zabbix-prod-host>/api_jsonrpc.php'
param allowedOrigins = 'https://<zabbix-cnh-prod-ui-host>'
param postgresAdminPassword = readEnvironmentVariable('POSTGRES_ADMIN_PASSWORD')
