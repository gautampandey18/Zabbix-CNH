import { useSearchParams } from 'react-router-dom';
import { EmptyState, PageHeader, SectionCard } from '@/design-system';
import { IncidentPicker } from '@/features/aiops/components/IncidentPicker';
import { RootCausePanel } from '@/features/aiops/components/RootCausePanel';

export default function RootCausePage() {
  const [params, setParams] = useSearchParams();
  const incidentId = params.get('incident');

  return (
    <>
      <PageHeader
        title="Root-cause analysis"
        subtitle="Ranked hypotheses with evidence and suggested remediation"
        breadcrumbs={[{ label: 'AIOps' }, { label: 'Root cause' }]}
        actions={
          <IncidentPicker
            value={incidentId}
            onChange={(id) => setParams(id ? { incident: id } : {}, { replace: true })}
          />
        }
      />
      <SectionCard title="Hypotheses">
        {incidentId ? (
          <RootCausePanel incidentId={incidentId} />
        ) : (
          <EmptyState
            title="Select an incident"
            description="Pick an active incident to see its root-cause analysis."
          />
        )}
      </SectionCard>
    </>
  );
}
