/**
 * Biznes xatosi.
 * status — HTTP kodi; code + params — mijoz (brauzer) xabarni o'z tilida ko'rsatishi uchun;
 * message — log va API mijozlari uchun o'qiladigan matn.
 */
export type ErrorCode =
  | 'REQUIRED' | 'TOO_LONG' | 'INVALID'
  | 'DUPLICATE_SKU' | 'NOT_FOUND' | 'INSUFFICIENT_STOCK' | 'VECTOR_MISMATCH'
  | 'BAD_JSON' | 'TOO_LARGE' | 'ROUTE_NOT_FOUND' | 'METHOD_NOT_ALLOWED' | 'FORBIDDEN' | 'SERVER'
  | 'UNAUTHORIZED' | 'WRONG_PASSWORD' | 'TOO_MANY_ATTEMPTS' | 'NO_CHANGE'
  | 'INVALID_CREDENTIALS' | 'USER_INACTIVE' | 'USERNAME_TAKEN' | 'INVALID_USERNAME' | 'WEAK_PASSWORD'
  | 'LAST_ADMIN' | 'SELF_CHANGE' | 'PENDING_APPROVAL' | 'SIGNUP_DISABLED';

export class AppError extends Error {
  status: number;
  code: ErrorCode;
  params: Record<string, string | number>;
  constructor(status: number, code: ErrorCode, message: string, params: Record<string, string | number> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.params = params;
  }
}
