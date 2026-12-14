import {
  beginFreshSignIn,
  clearSessionVisit,
  readSessionVisit,
  rememberSessionVisit,
  SESSION_IDLE_MS,
  sessionVisitExpired,
  takeFreshSignIn,
  writeSessionVisit,
} from "@/lib/session-lifetime"

function memoryStore() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value)
    },
    removeItem: (key: string) => {
      items.delete(key)
    },
  }
}

describe("session lifetime", () => {
  it("treats a missing visit as still signed in", () => {
    const store = memoryStore()
    expect(sessionVisitExpired("user-1", 1_000, store)).toBe(false)
  })

  it("keeps a session that was used within 24 hours", () => {
    const store = memoryStore()
    const now = 10_000_000
    writeSessionVisit("user-1", now - SESSION_IDLE_MS + 1, store)
    expect(sessionVisitExpired("user-1", now, store)).toBe(false)
  })

  it("expires a session with no visit for 24 hours", () => {
    const store = memoryStore()
    const now = 10_000_000
    writeSessionVisit("user-1", now - SESSION_IDLE_MS, store)
    expect(sessionVisitExpired("user-1", now, store)).toBe(true)
  })

  it("does not apply one account's visit to another", () => {
    const store = memoryStore()
    writeSessionVisit("user-1", 0, store)
    expect(sessionVisitExpired("user-2", SESSION_IDLE_MS + 5, store)).toBe(false)
  })

  it("records a new visit and ignores writes less than a minute apart", () => {
    const store = memoryStore()
    rememberSessionVisit("user-1", 1_000, store)
    rememberSessionVisit("user-1", 30_000, store)
    expect(readSessionVisit(store)?.at).toBe(1_000)
    rememberSessionVisit("user-1", 70_000, store)
    expect(readSessionVisit(store)).toEqual({ userId: "user-1", at: 70_000 })
  })

  it("marks only the next sign-in as a new login", () => {
    expect(takeFreshSignIn()).toBe(false)
    beginFreshSignIn()
    expect(takeFreshSignIn()).toBe(true)
    expect(takeFreshSignIn()).toBe(false)
  })

  it("clears the stored visit", () => {
    const store = memoryStore()
    writeSessionVisit("user-1", 5, store)
    clearSessionVisit(store)
    expect(readSessionVisit(store)).toBeNull()
  })
})
