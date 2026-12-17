import { useSearchParams } from 'react-router-dom';
import { EmptyState, PageHeader, SectionCard } from '@/design-system';
import { CorrelationGraphPanel } from '@/features/aiops/components/CorrelationGraphPanel';
import { IncidentPicker } from '@/features/aiops/components/IncidentPicker';

export default function CorrelationPage() {
  const [params, setParams] = useSearchParams();
  const incidentId = params.get('incident');

  return (
    <>
      <PageHeader
        title="Alert correlation"
        subtitle="How the engine linked hosts, services and Zabbix problems (topology, timing, text and tag similarity)"
        breadcrumbs={[{ label: 'AIOps' }, { label: 'Correlation' }]}
        actions={
          <IncidentPicker
            value={incidentId}
            onChange={(id) => setParams(id ? { incident: id } : {}, { replace: true })}
          />
        }
      />
      <SectionCard title="Correlation graph">
        {incidentId ? (
          <CorrelationGraphPanel incidentId={incidentId} height={560} />
        ) : (
          <EmptyState
            title="Select an incident"
            description="Pick an active incident to explore its correlation graph."
          />
        )}
      </SectionCard>
    </>
  );
}
