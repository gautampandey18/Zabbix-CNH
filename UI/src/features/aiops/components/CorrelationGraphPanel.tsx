import { useMemo, useState } from 'react';
import Grid from '@mui/material/Grid2';
import {
  Box,
  Button,
  Chip,
  Divider,
  Link,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { errorMessage } from '@/services/api/baseQuery';
import { EChart, EmptyState, ErrorState, SectionLoader, SeverityChip } from '@/design-system';
import { useGetCorrelationQuery } from '@/features/aiops/api/aiopsApi';
import { correlationOption } from '@/features/aiops/charts/correlationOption';
import type { CorrelationEdge, CorrelationGraph, CorrelationNode } from '@/types/domain';
import { routeTo } from '@/constants';

const REASON_TEXT: Record<CorrelationEdge['reason'], string> = {
  topology: 'Same host or service (topology)',
  temporal: 'Started close together in time',
  textual: 'Similar problem text',
  tag: 'Shared Zabbix tags',
};

/** Links touching a node, strongest first – the "why were these grouped" explanation. */
export function linksOf(graph: CorrelationGraph, nodeId: string) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  return graph.edges
    .filter((e) => e.source === nodeId || e.target === nodeId)
    .map((e) => ({ edge: e, other: byId.get(e.source === nodeId ? e.target : e.source) }))
    .filter((x): x is { edge: CorrelationEdge; other: CorrelationNode } => !!x.other)
    .sort((a, b) => b.edge.weight - a.edge.weight);
}

/** Default selection: the strongest-linked host, so the panel explains the grouping straight away. */
function defaultNode(graph: CorrelationGraph): string | null {
  const degree = (id: string) =>
    graph.edges.filter((e) => e.source === id || e.target === id).reduce((s, e) => s + e.weight, 0);
  const hosts = graph.nodes.filter((n) => n.kind === 'host');
  const pool = hosts.length ? hosts : graph.nodes;
  return [...pool].sort((a, b) => degree(b.id) - degree(a.id))[0]?.id ?? null;
}

function NodeDetails({
  graph,
  node,
  incidentId,
  onSelect,
}: {
  graph: CorrelationGraph;
  node: CorrelationNode;
  incidentId: string;
  onSelect: (id: string) => void;
}) {
  const links = linksOf(graph, node.id);
  const problems = links.filter((l) => l.other.kind === 'problem');
  return (
    <Paper variant="outlined" component="aside" aria-label="Selected entity" sx={{ p: 2, height: '100%' }}>
      <Typography variant="overline" color="text.secondary">
        Selected {node.kind}
      </Typography>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
        <Typography variant="h3" component="h3" sx={{ wordBreak: 'break-word' }}>
          {node.label}
        </Typography>
        {node.severity !== undefined && <SeverityChip severity={node.severity} />}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {links.length} link{links.length === 1 ? '' : 's'}
        {problems.length ? ` · ${problems.length} correlated problem${problems.length === 1 ? '' : 's'}` : ''}
      </Typography>
      <Divider sx={{ my: 1.5 }} />
      <Typography variant="subtitle2" gutterBottom>
        Why these alerts were grouped
      </Typography>
      {links.length ? (
        <List dense disablePadding>
          {links.slice(0, 8).map(({ edge, other }) => (
            <ListItem
              key={`${edge.source}-${edge.target}-${edge.reason}`}
              disableGutters
              secondaryAction={
                <Typography variant="caption" color="text.secondary">
                  {Math.round(edge.weight * 100)}%
                </Typography>
              }
            >
              <ListItemText
                primary={
                  <Link
                    component="button"
                    variant="body2"
                    onClick={() => onSelect(other.id)}
                    sx={{ textAlign: 'left' }}
                  >
                    {other.label}
                  </Link>
                }
                secondary={REASON_TEXT[edge.reason]}
              />
            </ListItem>
          ))}
        </List>
      ) : (
        <Typography variant="body2" color="text.secondary">
          No links recorded for this entity.
        </Typography>
      )}
      <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
        {node.kind === 'host' && (
          <Button size="small" variant="outlined" component={RouterLink} to={routeTo.host(node.label)}>
            Open host
          </Button>
        )}
        <Button size="small" variant="outlined" component={RouterLink} to={routeTo.rootCause(incidentId)}>
          See root-cause analysis
        </Button>
      </Stack>
    </Paper>
  );
}

export function CorrelationGraphPanel({ incidentId, height = 460 }: { incidentId: string; height?: number }) {
  const { data, error, isLoading, refetch } = useGetCorrelationQuery(incidentId);
  const option = useMemo(() => (data ? correlationOption(data) : null), [data]);
  const [picked, setPicked] = useState<string | null>(null);

  const reasons = useMemo(() => {
    const counts: Record<string, number> = {};
    data?.edges.forEach((e) => {
      counts[e.reason] = (counts[e.reason] ?? 0) + 1;
    });
    return Object.entries(counts);
  }, [data]);

  const onEvents = useMemo(
    () => ({
      click: (p: unknown) => {
        const x = p as { dataType?: string; data?: { id?: string } };
        if (x.dataType === 'node' && x.data?.id) setPicked(x.data.id);
      },
    }),
    [],
  );

  if (isLoading) return <SectionLoader rows={8} />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={refetch} />;
  if (!data || data.nodes.length === 0)
    return (
      <EmptyState
        title="No correlation data"
        description="The engine has not linked any alerts to this incident yet."
      />
    );

  const selectedId = picked && data.nodes.some((n) => n.id === picked) ? picked : defaultNode(data);
  const selected = data.nodes.find((n) => n.id === selectedId);

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
        <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
          {data.nodes.length} entities · {data.edges.length} links · click a node for details
        </Typography>
        {reasons.map(([r, n]) => (
          <Chip key={r} size="small" variant="outlined" label={`${r}: ${n}`} />
        ))}
      </Stack>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Box sx={{ minWidth: 520 }}>
              {option && (
                <EChart
                  option={option}
                  height={height}
                  onEvents={onEvents}
                  ariaLabel={`Correlation graph with ${data.nodes.length} entities and ${data.edges.length} relationships. Drag to explore.`}
                />
              )}
            </Box>
          </Box>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          {selected && <NodeDetails graph={data} node={selected} incidentId={incidentId} onSelect={setPicked} />}
        </Grid>
      </Grid>
    </Box>
  );
}
