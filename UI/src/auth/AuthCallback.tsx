import { Navigate } from 'react-router-dom';
import { RETURN_TO_KEY } from '@/auth/AuthProvider';

/** Landing route for the OIDC redirect_uri – forwards to the page the user originally requested. */
export function AuthCallback() {
  const target = sessionStorage.getItem(RETURN_TO_KEY) ?? '/';
  sessionStorage.removeItem(RETURN_TO_KEY);
  // Only allow same-origin relative paths (open-redirect guard).
  const safe = target.startsWith('/') && !target.startsWith('//') ? target : '/';
  return <Navigate to={safe} replace />;
}
