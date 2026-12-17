import { readJson } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { updateIncident, type IncidentPatch } from '@/modules/incidents/incident-update.service';
import { getIncidentWithAssignees } from '@/modules/incidents/incidents.service';

export const dynamic = 'force-dynamic';

/** GET /api/aiops/incidents/:id */
export const GET = tenantRoute<{ id: string }>('incidents:read', async ({ params, t }) =>
  json(await getIncidentWithAssignees(t, params.id)),
);

/** PATCH /api/aiops/incidents/:id  { version, status?, assignee?, rootCauseId?, resolutionNote?, acceptActiveProblems?, reopenReason? } */
export const PATCH = tenantRoute<{ id: string }>('incidents:update', async ({ req, params, t }) =>
  json(await updateIncident(t, params.id, await readJson<IncidentPatch>(req))),
);
