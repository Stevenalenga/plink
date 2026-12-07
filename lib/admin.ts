export const SUPER_ADMIN_EMAIL = "steven.alenga@gmail.com"

export function isSuperAdminEmail(email?: string | null) {
  return email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL
}
