import { HEADERS, HTTP_STATUS } from '@/constants';

export function json(data: unknown, status: number = HTTP_STATUS.OK, headers: Record<string, string> = {}): Response {
  const body = data === undefined ? null : JSON.stringify(data);
  return new Response(body, { status, headers: { [HEADERS.CONTENT_TYPE]: HEADERS.JSON, ...headers } });
}

export const noContent = () => json(undefined, HTTP_STATUS.NO_CONTENT);
export const created = () => json(undefined, HTTP_STATUS.CREATED);
