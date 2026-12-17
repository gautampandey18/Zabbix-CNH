import { analyzeRootCause, buildCorrelationGraph } from '@zabbix-cnh/aiops-core';
import { validateRcaFeedback, type CorrelationGraph, type RootCauseAnalysis } from '@zabbix-cnh/contracts';
import { badRequest, db, getIncidentProblems, getRca, type TenantContext } from '@zabbix-cnh/server-common';
import { audit } from '@/core/audit/audit.service';
import { requireIncident } from '@/modules/incidents/incidents.service';

export async function getCorrelationGraph(t: TenantContext, incidentId: string): Promise<CorrelationGraph> {
  const incident = await requireIncident(t, incidentId);
  return buildCorrelationGraph(incident.id, await getIncidentProblems(incident.id));
}

/** Latest stored analysis; computed on the fly if the engine has not produced one yet. */
export async function getRootCause(t: TenantContext, incidentId: string): Promise<RootCauseAnalysis> {
  const incident = await requireIncident(t, incidentId);
  return (await getRca(incident.id)) ?? analyzeRootCause(incident.id, await getIncidentProblems(incident.id));
}

export interface RcaFeedbackBody {
  candidateId?: string;
  verdict?: string;
  reason?: string;
  details?: string;
}

/** Human-in-the-loop feedback, stored for model training and audited. */
export async function recordRcaFeedback(t: TenantContext, incidentId: string, body: RcaFeedbackBody): Promise<void> {
  const errors = validateRcaFeedback(body);
  if (Object.keys(errors).length) throw badRequest(errors);
  const incident = await requireIncident(t, incidentId);
  await db().query(
    `INSERT INTO rca_feedback (incident_id, candidate_id, verdict, reason, details, user_id) VALUES ($1,$2,$3,$4,$5,$6)`,
    [incident.id, body.candidateId, body.verdict, body.reason ?? null, body.details?.trim() || null, t.user.id],
  );
  audit(t, 'rca.feedback', incident.id, { candidateId: body.candidateId, verdict: body.verdict, reason: body.reason });
}
