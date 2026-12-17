-- AIOps platform schema (PostgreSQL 15+). Applied automatically by the postgres container
-- in docker-compose; in Azure run it with your migration tool of choice (Flyway, sqitch, psql).

CREATE TABLE IF NOT EXISTS tenants (
  id          text PRIMARY KEY,
  name        text NOT NULL
);

-- Zabbix host groups that belong to each tenant. Used to filter every Zabbix API call
-- and to map streamed events to a tenant.
CREATE TABLE IF NOT EXISTS tenant_host_groups (
  tenant_id   text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  group_name  text NOT NULL,
  PRIMARY KEY (tenant_id, group_name)
);
CREATE INDEX IF NOT EXISTS tenant_host_groups_group ON tenant_host_groups(group_name);

-- Per-tenant roles. user_id = Entra object id (oid).
CREATE TABLE IF NOT EXISTS user_tenant_roles (
  user_id     text NOT NULL,
  tenant_id   text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('viewer','operator','engineer','tenant_admin','platform_admin')),
  is_default  boolean NOT NULL DEFAULT false,
  display_name text,
  PRIMARY KEY (user_id, tenant_id, role)
);

-- Problems as seen by the AIOps engine (fed from zabbix.events.raw).
CREATE TABLE IF NOT EXISTS problems (
  id            text PRIMARY KEY,               -- Zabbix eventid
  tenant_id     text NOT NULL REFERENCES tenants(id),
  host_id       text NOT NULL,                  -- Zabbix technical host name
  host_name     text NOT NULL,
  name          text NOT NULL,
  severity      smallint NOT NULL CHECK (severity BETWEEN 0 AND 5),
  service       text,
  tags          jsonb NOT NULL DEFAULT '{}',
  started_at    timestamptz NOT NULL,
  resolved_at   timestamptz,
  acknowledged  boolean NOT NULL DEFAULT false,
  incident_id   text
);
CREATE INDEX IF NOT EXISTS problems_active ON problems(tenant_id, severity DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS problems_incident ON problems(incident_id);
CREATE INDEX IF NOT EXISTS problems_host ON problems(tenant_id, host_id) WHERE resolved_at IS NULL;

CREATE SEQUENCE IF NOT EXISTS incident_seq START 1000;

CREATE TABLE IF NOT EXISTS incidents (
  id                text PRIMARY KEY DEFAULT ('INC-' || nextval('incident_seq')),
  tenant_id         text NOT NULL REFERENCES tenants(id),
  title             text NOT NULL,
  summary           text NOT NULL DEFAULT '',
  severity          smallint NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','mitigated','resolved')),
  assignee          text,
  services          text[] NOT NULL DEFAULT '{}',
  correlation_score real NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  last_activity_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz,
  root_cause_id     text,
  resolution_note   text,
  version           integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS incidents_tenant_status ON incidents(tenant_id, status, severity DESC);

ALTER TABLE problems
  DROP CONSTRAINT IF EXISTS problems_incident_fk,
  ADD CONSTRAINT problems_incident_fk FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS incident_timeline (
  id          bigserial PRIMARY KEY,
  incident_id text NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  kind        text NOT NULL CHECK (kind IN ('problem','status','comment','rca')),
  text        text NOT NULL,
  author      text
);
CREATE INDEX IF NOT EXISTS incident_timeline_incident ON incident_timeline(incident_id, at);

CREATE TABLE IF NOT EXISTS rca (
  incident_id   text PRIMARY KEY REFERENCES incidents(id) ON DELETE CASCADE,
  generated_at  timestamptz NOT NULL DEFAULT now(),
  model_version text NOT NULL,
  candidates    jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS rca_feedback (
  id            bigserial PRIMARY KEY,
  incident_id   text NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  candidate_id  text NOT NULL,
  verdict       text NOT NULL CHECK (verdict IN ('confirmed','rejected')),
  reason        text,
  details       text,
  user_id       text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
