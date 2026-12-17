export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (fieldErrors: Record<string, string>, message = 'Validation failed') =>
  new HttpError(400, message, fieldErrors);
export const forbidden = (message = 'Your role in this tenant does not allow this action.') =>
  new HttpError(403, message);
export const notFound = (what = 'Not found') => new HttpError(404, what);
export const conflict = (message: string) => new HttpError(409, message);
