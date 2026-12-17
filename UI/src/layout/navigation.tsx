import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import DnsOutlinedIcon from '@mui/icons-material/DnsOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import CrisisAlertOutlinedIcon from '@mui/icons-material/CrisisAlertOutlined';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import PsychologyOutlinedIcon from '@mui/icons-material/PsychologyOutlined';
import CableOutlinedIcon from '@mui/icons-material/CableOutlined';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import RuleOutlinedIcon from '@mui/icons-material/RuleOutlined';
import type { Permission } from '@/auth/permissions';
import { ROUTES } from '@/constants';
import type { ReactNode } from 'react';

export interface NavItem {
  label: string;
  to: string;
  icon: ReactNode;
  requires: Permission;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/** Single source for the side nav; items are filtered by the active tenant's permissions. */
export const NAV: NavSection[] = [
  {
    title: 'Monitoring',
    items: [
      { label: 'Overview', to: ROUTES.MONITORING, icon: <DashboardOutlinedIcon />, requires: 'monitoring:read' },
      { label: 'Hosts', to: ROUTES.HOSTS, icon: <DnsOutlinedIcon />, requires: 'monitoring:read' },
      { label: 'Problems', to: ROUTES.PROBLEMS, icon: <ReportProblemOutlinedIcon />, requires: 'monitoring:read' },
    ],
  },
  {
    title: 'AIOps',
    items: [
      { label: 'Incidents', to: ROUTES.INCIDENTS, icon: <CrisisAlertOutlinedIcon />, requires: 'incidents:read' },
      { label: 'Correlation', to: ROUTES.CORRELATION, icon: <HubOutlinedIcon />, requires: 'correlation:read' },
      { label: 'Root cause', to: ROUTES.ROOT_CAUSE, icon: <PsychologyOutlinedIcon />, requires: 'rca:read' },
    ],
  },
  {
    title: 'Platform',
    items: [
      { label: 'Integrations', to: ROUTES.INTEGRATIONS, icon: <CableOutlinedIcon />, requires: 'monitoring:read' },
    ],
  },
  {
    title: 'Reference',
    items: [
      { label: 'System states', to: ROUTES.SYSTEM_STATES, icon: <WidgetsOutlinedIcon />, requires: 'monitoring:read' },
      {
        label: 'Validation rules',
        to: ROUTES.VALIDATION_RULES,
        icon: <RuleOutlinedIcon />,
        requires: 'monitoring:read',
      },
    ],
  },
];

export function filterNav(nav: NavSection[], granted: Set<Permission>): NavSection[] {
  return nav
    .map((s) => ({ ...s, items: s.items.filter((i) => granted.has(i.requires)) }))
    .filter((s) => s.items.length > 0);
}

/** Label of the nav item that best matches a path (longest prefix) – used as the page name in the phone header. */
export function navLabelFor(pathname: string, nav: NavSection[] = NAV): string | undefined {
  return nav
    .flatMap((s) => s.items)
    .filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0]?.label;
}
