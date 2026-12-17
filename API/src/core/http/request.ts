import { HttpError } from '@zabbix-cnh/server-common';
import { HTTP_STATUS, MESSAGES } from '@/constants';

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(HTTP_STATUS.BAD_REQUEST, MESSAGES.INVALID_JSON);
  }
}

export const queryOf = (req: Request): URLSearchParams => new URL(req.url).searchParams;

/** Integer in [min, max] or undefined. */
export function intParam(value: string | null, min: number, max: number): number | undefined {
  if (value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}
