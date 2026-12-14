export const SESSION_IDLE_MS = 24 * 60 * 60 * 1000

const STORAGE_KEY = "mapsocial.session.visitedAt"
const EXPIRED_NOTICE_KEY = "mapsocial.session.expiredNotice"
const WRITE_GAP_MS = 60 * 1000

let freshSignIn = false

export function beginFreshSignIn() {
  freshSignIn = true
}

export function takeFreshSignIn() {
  const fresh = freshSignIn
  freshSignIn = false
  return fresh
}

type Visit = { userId: string; at: number }

type VisitStore = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

function browserStore(): VisitStore | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readSessionVisit(store: VisitStore | null = browserStore()): Visit | null {
  if (!store) return null
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Visit>
    if (typeof parsed.userId !== "string" || typeof parsed.at !== "number" || !Number.isFinite(parsed.at)) return null
    return { userId: parsed.userId, at: parsed.at }
  } catch {
    return null
  }
}

export function writeSessionVisit(userId: string, at = Date.now(), store: VisitStore | null = browserStore()) {
  if (!store) return
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ userId, at }))
  } catch {
    // Ignore private-mode storage failures. The Supabase session still signs out on the next check that can read a stamp.
  }
}

export function clearSessionVisit(store: VisitStore | null = browserStore()) {
  if (!store) return
  try {
    store.removeItem(STORAGE_KEY)
  } catch {
    // Ignore private-mode storage failures.
  }
}

export function sessionVisitExpired(userId: string, now = Date.now(), store: VisitStore | null = browserStore()) {
  const visit = readSessionVisit(store)
  if (!visit || visit.userId !== userId) return false
  return now - visit.at >= SESSION_IDLE_MS
}

export function rememberSessionVisit(userId: string, now = Date.now(), store: VisitStore | null = browserStore()) {
  const visit = readSessionVisit(store)
  if (visit && visit.userId === userId && now - visit.at < WRITE_GAP_MS) return
  writeSessionVisit(userId, now, store)
}

export function markExpiredSessionNotice() {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(EXPIRED_NOTICE_KEY, "1")
  } catch {
    // The login page still asks for a new sign-in when the session is gone.
  }
}

export function consumeExpiredSessionNotice() {
  if (typeof window === "undefined") return false
  try {
    if (window.sessionStorage.getItem(EXPIRED_NOTICE_KEY) !== "1") return false
    window.sessionStorage.removeItem(EXPIRED_NOTICE_KEY)
    return true
  } catch {
    return false
  }
}
