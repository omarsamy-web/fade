export type ErrorCode =
  | "VALIDATION" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT"
  | "RATE_LIMITED" | "INVALID_CREDENTIALS" | "OTP_INVALID" | "SUSPENDED";

const status: Record<ErrorCode, number> = {
  VALIDATION: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409,
  RATE_LIMITED: 429, INVALID_CREDENTIALS: 401, OTP_INVALID: 400, SUSPENDED: 403,
};

export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message?: string) {
    super(message ?? code);
    this.status = status[code];
  }
}
