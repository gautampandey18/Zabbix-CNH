// Zabbix-CNH – UAT environment. Secrets come from the pipeline / Key Vault, never from this file.
using '../main.bicep'

param environment = 'uat'
param location = 'westeurope' // confirm the region with CNH (data residency)

param eventHubsSku = 'Premium'
param eventHubsCapacity = 1
param postgresSku = 'Standard_D2ds_v5'
param postgresTier = 'GeneralPurpose'
param postgresStorageGb = 128
param postgresHa = false
param apiMinReplicas = 2
param gatewayMinReplicas = 2
param engineMaxReplicas = 3
param enableFrontDoor = true

param entraTenantId = '<entra-tenant-id>'
param apiAppId = '<zabbix-cnh-api-uat-app-id>'
param zabbixApiUrl = 'https://<zabbix-uat-host>/api_jsonrpc.php'
param allowedOrigins = 'https://<zabbix-cnh-uat-ui-host>'
param postgresAdminPassword = readEnvironmentVariable('POSTGRES_ADMIN_PASSWORD')
