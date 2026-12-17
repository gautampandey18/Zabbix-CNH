import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { config } from './config.js';
import { HttpError } from './errors.js';

export interface Principal {
  /** Entra object id (oid) – stable user key used in user_tenant_roles. */
  id: string;
  name: string;
  email: string;
  /** Token expiry (unix seconds) – the WS gateway closes sockets when it passes. */
  exp: number;
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/** Validates an Entra ID access token (signature, issuer, audience, expiry). */
export async function verifyAccessToken(token: string | null | undefined): Promise<Principal> {
  if (!token) throw new HttpError(401, 'Missing bearer token');

  if (config.authMode === 'mock') {
    if (token !== 'mock-token') throw new HttpError(401, 'Invalid token');
    return {
      id: 'dev-user',
      name: 'Dev User',
      email: 'dev.user@example.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
  }

  jwks ??= createRemoteJWKSet(new URL(config.oidc.jwksUri));
  let payload: JWTPayload & { oid?: string; name?: string; preferred_username?: string; email?: string };
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      issuer: config.oidc.issuer,
      audience: config.oidc.audience,
      clockTolerance: 60,
    }));
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
  const id = payload.oid ?? payload.sub;
  if (!id) throw new HttpError(401, 'Token has no subject');
  return {
    id,
    name: payload.name ?? 'User',
    email: payload.email ?? payload.preferred_username ?? '',
    exp: payload.exp ?? 0,
  };
}

export function bearerFrom(header: string | null | undefined): string | null {
  const m = header?.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}
