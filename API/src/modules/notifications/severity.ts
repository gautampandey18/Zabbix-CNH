const NAMES = ['Not classified', 'Information', 'Warning', 'Average', 'High', 'Disaster'];

export const severityName = (s: number): string => NAMES[s] ?? 'Unknown';
