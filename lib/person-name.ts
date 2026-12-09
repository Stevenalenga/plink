type NameSource = {
  full_name?: unknown
  name?: unknown
  preferred_username?: unknown
  given_name?: unknown
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

export function isPlaceholderName(value: string | null | undefined, email?: string | null) {
  const name = text(value)
  if (!name) return true
  if (name.toLowerCase() === "user") return true
  if (name.includes("@")) return true
  if (email && name.toLowerCase() === email.trim().toLowerCase()) return true
  return false
}

export function personName(source: NameSource | null | undefined, email?: string | null) {
  const candidates = [source?.full_name, source?.name, source?.preferred_username, source?.given_name]
  for (const candidate of candidates) {
    const name = text(candidate)
    if (!isPlaceholderName(name, email)) return name
  }
  const local = email?.split("@")[0]?.trim()
  return local || "Member"
}
