export const CATEGORIES = ["food", "shop", "service", "event", "other"] as const

export type Category = (typeof CATEGORIES)[number]

export function parseCategory(value: unknown): Category {
  const text = typeof value === "string" ? value : ""
  return (CATEGORIES as readonly string[]).includes(text) ? text as Category : "other"
}

export function categoryLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
