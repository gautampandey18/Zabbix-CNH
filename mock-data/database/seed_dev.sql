-- Development seed only. Matches the Zabbix simulator's host groups and the mock user.
INSERT INTO tenants (id, name) VALUES
  ('cnh-agri', 'Agriculture Plants'),
  ('cnh-cons', 'Construction IT'),
  ('cnh-dealer', 'Dealer Network')
ON CONFLICT DO NOTHING;

INSERT INTO tenant_host_groups (tenant_id, group_name) VALUES
  ('cnh-agri', 'AGRI/ERP'), ('cnh-agri', 'AGRI/MES'), ('cnh-agri', 'AGRI/Network'), ('cnh-agri', 'AGRI/Telematics'),
  ('cnh-cons', 'CONS/ERP'), ('cnh-cons', 'CONS/Network'),
  ('cnh-dealer', 'DEALER/Portal'), ('cnh-dealer', 'DEALER/Network')
ON CONFLICT DO NOTHING;

-- "dev-user" is the principal returned when AUTH_MODE=mock.
INSERT INTO user_tenant_roles (user_id, tenant_id, role, is_default, display_name) VALUES
  ('dev-user', 'cnh-agri', 'engineer', true, 'Dev User'),
  ('dev-user', 'cnh-cons', 'viewer', false, 'Dev User'),
  ('dev-user', 'cnh-dealer', 'operator', false, 'Dev User'),
  ('u-rsharma', 'cnh-agri', 'engineer', false, 'R. Sharma'),
  ('u-averma', 'cnh-agri', 'operator', false, 'A. Verma'),
  ('u-noc', 'cnh-agri', 'operator', false, 'NOC team')
ON CONFLICT DO NOTHING;
