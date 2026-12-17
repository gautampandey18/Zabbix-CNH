import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ForbiddenPage, NotFoundPage } from '@/app/routes/StatusPages';
import { AuthCallback } from '@/auth/AuthCallback';
import { RequirePermission } from '@/auth/Can';
import type { Permission } from '@/auth/permissions';
import { ROUTES, relative } from '@/constants';
import { AppShell } from '@/layout/AppShell';

/*
 * Route-level code splitting: every screen is its own chunk, downloaded the first time
 * the user opens it (React.lazy + Suspense in AppShell). R1 and R2 never load each other.
 */
interface AppRoute {
  path: string;
  permission: Permission;
  component: LazyExoticComponent<ComponentType>;
}

const APP_ROUTES: AppRoute[] = [
  // R1 – Monitoring
  {
    path: ROUTES.MONITORING,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/monitoring/pages/MonitoringOverviewPage')),
  },
  {
    path: ROUTES.HOSTS,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/monitoring/pages/HostsPage')),
  },
  {
    path: ROUTES.HOST_DETAIL,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/monitoring/pages/HostDetailPage')),
  },
  {
    path: ROUTES.PROBLEMS,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/monitoring/pages/ProblemsPage')),
  },
  // R2 – AIOps
  {
    path: ROUTES.INCIDENTS,
    permission: 'incidents:read',
    component: lazy(() => import('@/features/aiops/pages/IncidentsPage')),
  },
  {
    path: ROUTES.INCIDENT_DETAIL,
    permission: 'incidents:read',
    component: lazy(() => import('@/features/aiops/pages/IncidentDetailPage')),
  },
  {
    path: ROUTES.CORRELATION,
    permission: 'correlation:read',
    component: lazy(() => import('@/features/aiops/pages/CorrelationPage')),
  },
  {
    path: ROUTES.ROOT_CAUSE,
    permission: 'rca:read',
    component: lazy(() => import('@/features/aiops/pages/RootCausePage')),
  },
  // Platform & reference
  {
    path: ROUTES.INTEGRATIONS,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/platform/pages/IntegrationsPage')),
  },
  {
    path: ROUTES.SYSTEM_STATES,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/platform/pages/SystemStatesPage')),
  },
  {
    path: ROUTES.VALIDATION_RULES,
    permission: 'monitoring:read',
    component: lazy(() => import('@/features/platform/pages/ValidationRulesPage')),
  },
];

export function AppRoutes() {
  return (
    <Routes>
      <Route path={relative(ROUTES.AUTH_CALLBACK)} element={<AuthCallback />} />
      <Route element={<AppShell />}>
        <Route index element={<Navigate to={ROUTES.MONITORING} replace />} />
        {APP_ROUTES.map(({ path, permission, component: Page }) => (
          <Route
            key={path}
            path={relative(path)}
            element={
              <RequirePermission perform={permission}>
                <Page />
              </RequirePermission>
            }
          />
        ))}
        <Route path={relative(ROUTES.FORBIDDEN)} element={<ForbiddenPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
