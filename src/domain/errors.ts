export type DomainErrorCode = 'INVALID_INPUT' | 'NOT_FOUND' | 'CONFLICT';

/** Thrown by every domain function; nothing is written when one is thrown. */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly field?: string;

  constructor(code: DomainErrorCode, message: string, field?: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    if (field !== undefined) this.field = field;
  }
}

export const invalid = (field: string, message: string) =>
  new DomainError('INVALID_INPUT', message, field);

/** One message per field, never naming the ID, so absent, deleted and foreign IDs are indistinguishable (R2). */
export const notFound = (field: string) =>
  new DomainError('NOT_FOUND', `${field} does not name anything you own`, field);

export const conflict = (message: string, field?: string) =>
  new DomainError('CONFLICT', message, field);
