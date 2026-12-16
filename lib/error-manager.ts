/**
 * Turns raw failures into the sentence a person should see.
 * API responses keep "Unauthorized" and "Invalid token" so session refresh still works.
 * Everything shown in the interface should go through userFacingMessage first.
 */

const AUTH_SENTINELS = new Set(["Unauthorized", "Invalid token"])

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|fetch failed|econnrefused|econnreset|etimedout|enotfound/i

const TECHNICAL = new RegExp(
  [
    "duplicate key",
    "violates (?:foreign key|check|unique|not-null)",
    "relation [\"'].+[\"'] does not exist",
    "column [\"'].+[\"']",
    "\\bPGRST\\d+\\b",
    "\\bJWT\\b",
    "invalid input syntax",
    "syntax error at",
    "password authentication",
    "service role",
    "supabase",
    "internal server error",
    "request failed",
    "typeerror",
    "referenceerror",
    "syntaxerror",
    "cannot read propert",
    "undefined is not",
    "is not a function",
    "unexpected token",
    "\\bat\\s+\\S+\\.(?:ts|tsx|js|jsx):\\d+",
  ].join("|"),
  "i",
)

const JWT = /eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}/

export class AppError extends Error {
  status?: number
  raw: string

  constructor(message: string, status?: number, raw?: string) {
    super(message)
    this.name = "AppError"
    this.status = status
    this.raw = raw || message
  }
}

export function isAuthError(error: unknown): boolean {
  if (error instanceof AppError && error.status === 401) return true
  if (!(error instanceof Error)) return false
  return AUTH_SENTINELS.has(error.message) || error.message === "Sign in to continue."
}

export function rawErrorMessage(error: unknown): string {
  if (typeof error === "string") return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message: unknown }).message
    if (typeof message === "string") return message
  }
  return ""
}

export function redactSecrets(value: string): string {
  return value
    .replace(/bearer\s+[a-z0-9\-._~+/]+=*/gi, "bearer [redacted]")
    .replace(JWT, "[redacted]")
}

export function fallbackMessage(status?: number): string {
  switch (status) {
    case 400:
      return "Check the details and try again."
    case 401:
      return "Sign in to continue."
    case 403:
      return "You don't have permission to do that."
    case 404:
      return "We couldn't find that."
    case 408:
    case 504:
      return "That took too long. Try again."
    case 429:
      return "Too many attempts. Wait a moment and try again."
    case 503:
      return "This is temporarily unavailable. Try again shortly."
    default:
      return "Something went wrong. Please try again."
  }
}

export function userFacingMessage(error: unknown, status = 500): string {
  const raw = redactSecrets(rawErrorMessage(error)).replace(/\s+/g, " ").trim()
  if (!raw) return fallbackMessage(status)
  if (raw === "Unauthorized" || raw === "Invalid token") return "Sign in to continue."
  if (raw === "Forbidden") return "You don't have permission to do that."
  if (NETWORK.test(raw)) return "Check your connection and try again."
  if (JWT.test(rawErrorMessage(error)) || TECHNICAL.test(raw) || raw.length > 300) {
    return fallbackMessage(status)
  }
  return raw
}

/** Wire message for API responses. Auth sentinels stay exact so the client can refresh the session. */
export function responseErrorMessage(error: string, status: number): string {
  if (AUTH_SENTINELS.has(error)) return error
  return userFacingMessage(error, status)
}
