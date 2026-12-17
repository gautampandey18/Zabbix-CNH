// Zabbix-CNH – QA environment. Secrets come from the pipeline / Key Vault, never from this file.
using '../main.bicep'

param environment = 'qa'
param location = 'westeurope' // confirm the region with CNH (data residency)

param eventHubsSku = 'Standard'
param eventHubsCapacity = 1
param postgresSku = 'Standard_B2ms'
param postgresTier = 'Burstable'
param postgresStorageGb = 64
param postgresHa = false
param apiMinReplicas = 1
param gatewayMinReplicas = 1
param engineMaxReplicas = 2
param enableFrontDoor = true

param entraTenantId = '<entra-tenant-id>'
param apiAppId = '<zabbix-cnh-api-qa-app-id>'
param zabbixApiUrl = 'https://<zabbix-qa-host>/api_jsonrpc.php'
param allowedOrigins = 'https://<zabbix-cnh-qa-ui-host>'
param postgresAdminPassword = readEnvironmentVariable('POSTGRES_ADMIN_PASSWORD')
