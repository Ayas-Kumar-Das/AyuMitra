/** Defines errors that the API can return with a public status and a readable message. */

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function requireCondition(value, message) {
  if (!value) throw new ApiError(400, 'invalid_request', message);
}

export function found(value) {
  if (!value) throw new ApiError(404, 'not_found', 'Resource not found.');
  return value;
}
