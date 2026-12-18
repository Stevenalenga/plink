"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BrandMark } from "@/components/brand-mark"
import { isSuperAdminEmail } from "@/lib/admin"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type Owner = { name?: string | null; email?: string | null } | Array<{ name?: string | null; email?: string | null }> | null

type AdminUser = {
  id: string
  name: string | null
  email: string | null
  contact: string | null
  created_at: string
  last_sign_in_at: string | null
  banned_until: string | null
  role: string | null
}

const PEOPLE_PAGE_SIZE = 20

type LocationRow = {
  id: string
  name: string
  visibility: string
  lat: number
  lng: number
  created_at: string
  expires_at: string | null
  users: Owner
}

type ProductRow = {
  id: string
  title: string
  status: string
  visibility: string
  price: number | null
  currency: string
  expires_at: string
  created_at: string
  users: Owner
}

type AppErrorRow = {
  id: string
  created_at: string
  source: "client" | "server"
  message: string
  detail: string | null
  path: string | null
  status: number | null
  user_id: string | null
  context: { action?: string } | null
}

type NoticeRow = {
  id: string
  created_at: string
  message: string
  recipientCount: number
}

type ReportRow = {
  id: string
  created_at: string
  reason: string
  targetType: "user" | "location" | "product" | "message" | "comment" | "review"
  targetId: string
  targetLabel: string
  subjectUserId: string | null
  reporter: { id: string; name: string | null; email: string | null } | null
}

function formatWhen(value: string | null) {
  if (!value) return "—"
  return new Date(value).toLocaleString()
}

function ownerLabel(owner: Owner) {
  const person = Array.isArray(owner) ? owner[0] : owner
  return person?.name || person?.email || "—"
}

function errorWhere(row: AppErrorRow) {
  const action = row.context && typeof row.context === "object" ? row.context.action : undefined
  if (row.path && action) return `${row.path} · ${action}`
  return row.path || action || "—"
}

function isSuspended(value: string | null) {
  if (!value) return false
  return new Date(value).getTime() > Date.now()
}

async function adminRequest(path: string, token: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Request failed")
  }
  return data
}

export default function AdminPage() {
  const { user, session, isAuthenticated, isLoading, signOut } = useUser()
  const router = useRouter()
  const [profiles, setProfiles] = useState<AdminUser[]>([])
  const [locations, setLocations] = useState<LocationRow[]>([])
  const [products, setProducts] = useState<ProductRow[]>([])
  const [notices, setNotices] = useState<NoticeRow[]>([])
  const [reports, setReports] = useState<ReportRow[]>([])
  const [appErrors, setAppErrors] = useState<AppErrorRow[]>([])
  const [errorsNote, setErrorsNote] = useState("")
  const [counts, setCounts] = useState({ users: 0, locations: 0, ads: 0 })
  const [loadError, setLoadError] = useState("")
  const [actionError, setActionError] = useState("")
  const [actionNote, setActionNote] = useState("")
  const [ready, setReady] = useState(false)
  const [editing, setEditing] = useState<AdminUser | null>(null)
  const [editName, setEditName] = useState("")
  const [editEmail, setEditEmail] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [userQuery, setUserQuery] = useState("")
  const [userPage, setUserPage] = useState(0)
  const [locationQuery, setLocationQuery] = useState("")
  const [adQuery, setAdQuery] = useState("")
  const [notice, setNotice] = useState("")
  const [noticeUserId, setNoticeUserId] = useState("all")
  const [sendingNotice, setSendingNotice] = useState(false)

  useEffect(() => {
    if (isLoading) return
    if (!isAuthenticated || !isSuperAdminEmail(user?.email)) {
      router.replace("/admin/login")
      return
    }
    setReady(true)
  }, [isAuthenticated, isLoading, user, router])

  const load = async (token: string) => {
    setLoadError("")
    const [usersResult, locationsResult, productsResult, noticesResult, reportsResult, errorsResult] = await Promise.all([
      adminRequest("/api/admin/users", token).catch((error: Error) => error),
      adminRequest("/api/admin/locations", token).catch((error: Error) => error),
      adminRequest("/api/admin/products", token).catch((error: Error) => error),
      adminRequest("/api/admin/notices", token).catch((error: Error) => error),
      adminRequest("/api/admin/reports", token).catch((error: Error) => error),
      adminRequest("/api/admin/errors", token).catch((error: Error) => error),
    ])

    if (usersResult instanceof Error) setLoadError(usersResult.message)
    else {
      const users = usersResult as AdminUser[]
      setProfiles(users)
      setCounts((current) => ({ ...current, users: users.length }))
    }

    if (locationsResult instanceof Error) setLoadError(locationsResult.message)
    else {
      setLocations(locationsResult.locations || [])
      setCounts((current) => ({ ...current, locations: locationsResult.total || 0 }))
    }

    if (productsResult instanceof Error) setLoadError(productsResult.message)
    else {
      setProducts(productsResult.products || [])
      setCounts((current) => ({ ...current, ads: productsResult.total || 0 }))
    }

    if (!(noticesResult instanceof Error)) setNotices(noticesResult.notices || [])
    if (reportsResult instanceof Error) setLoadError(reportsResult.message)
    else setReports(reportsResult.reports || [])

    if (errorsResult instanceof Error) setErrorsNote(errorsResult.message)
    else {
      setErrorsNote("")
      setAppErrors(errorsResult.errors || [])
    }
  }

  useEffect(() => {
    if (!ready || !session?.access_token) return
    load(session.access_token)
  }, [ready, session?.access_token])

  const filteredUsers = useMemo(() => {
    const query = userQuery.trim().toLowerCase()
    if (!query) return profiles
    return profiles.filter((profile) =>
      `${profile.name || ""} ${profile.email || ""} ${profile.contact || ""}`.toLowerCase().includes(query)
    )
  }, [profiles, userQuery])
  const userPageCount = Math.max(1, Math.ceil(filteredUsers.length / PEOPLE_PAGE_SIZE))
  const currentUserPage = Math.min(userPage, userPageCount - 1)
  const visibleUsers = filteredUsers.slice(currentUserPage * PEOPLE_PAGE_SIZE, currentUserPage * PEOPLE_PAGE_SIZE + PEOPLE_PAGE_SIZE)
  const userRangeStart = filteredUsers.length === 0 ? 0 : currentUserPage * PEOPLE_PAGE_SIZE + 1
  const userRangeEnd = Math.min(filteredUsers.length, (currentUserPage + 1) * PEOPLE_PAGE_SIZE)

  const filteredLocations = useMemo(() => {
    const query = locationQuery.trim().toLowerCase()
    if (!query) return locations
    return locations.filter((location) => `${location.name} ${ownerLabel(location.users)} ${location.visibility}`.toLowerCase().includes(query))
  }, [locations, locationQuery])

  const filteredAds = useMemo(() => {
    const query = adQuery.trim().toLowerCase()
    if (!query) return products
    return products.filter((product) => `${product.title} ${ownerLabel(product.users)} ${product.status}`.toLowerCase().includes(query))
  }, [products, adQuery])

  const runAction = async (id: string, path: string, init: RequestInit, confirmMessage: string) => {
    if (!session?.access_token) return
    if (!window.confirm(confirmMessage)) return
    setActionError("")
    setActionNote("")
    setBusyId(id)
    try {
      await adminRequest(path, session.access_token, init)
      await load(session.access_token)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Request failed")
    } finally {
      setBusyId(null)
    }
  }

  const handleReport = async (report: ReportRow, action: "suspend" | "remove") => {
    if (!session?.access_token) return
    const confirmMessage = action === "suspend"
      ? "Suspend this person and mark the report handled?"
      : "Remove this and mark the report handled?"
    if (!window.confirm(confirmMessage)) return
    setActionError("")
    setActionNote("")
    setBusyId(report.id)
    try {
      if (action === "suspend" && report.subjectUserId) {
        await adminRequest(`/api/admin/users/${report.subjectUserId}/suspend`, session.access_token, {
          method: "POST",
          body: JSON.stringify({ suspended: true }),
        })
      }
      if (action === "remove" && report.targetType === "location") {
        await adminRequest(`/api/admin/locations/${report.targetId}`, session.access_token, { method: "DELETE" })
      }
      if (action === "remove" && report.targetType === "product") {
        await adminRequest(`/api/admin/products/${report.targetId}`, session.access_token, { method: "DELETE" })
      }
      if (action === "remove" && report.targetType === "comment") {
        await adminRequest(`/api/admin/comments/${report.targetId}`, session.access_token, { method: "DELETE" })
      }
      if (action === "remove" && report.targetType === "review") {
        await adminRequest(`/api/admin/reviews/${report.targetId}`, session.access_token, { method: "DELETE" })
      }
      await adminRequest(`/api/admin/reports/${report.id}`, session.access_token, {
        method: "PATCH",
        body: JSON.stringify({ status: "actioned" }),
      })
      await load(session.access_token)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Request failed")
    } finally {
      setBusyId(null)
    }
  }

  const openEdit = (profile: AdminUser) => {
    setEditing(profile)
    setEditName(profile.name || "")
    setEditEmail(profile.email || "")
    setActionError("")
  }

  const saveEdit = async () => {
    if (!editing || !session?.access_token) return
    setActionError("")
    setBusyId(editing.id)
    try {
      await adminRequest(`/api/admin/users/${editing.id}`, session.access_token, {
        method: "PATCH",
        body: JSON.stringify({ name: editName, email: editEmail }),
      })
      setEditing(null)
      await load(session.access_token)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Request failed")
    } finally {
      setBusyId(null)
    }
  }

  const sendNotice = async () => {
    if (!session?.access_token) return
    setActionError("")
    setActionNote("")
    setSendingNotice(true)
    try {
      const result = await adminRequest("/api/admin/notices", session.access_token, {
        method: "POST",
        body: JSON.stringify({
          message: notice,
          userId: noticeUserId === "all" ? undefined : noticeUserId,
        }),
      })
      setNotice("")
      setActionNote(`Sent to ${result.sent} notification bell${result.sent === 1 ? "" : "s"}. Emails delivered: ${result.emailed}.`)
      await load(session.access_token)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Request failed")
    } finally {
      setSendingNotice(false)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    router.replace("/admin/login")
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Checking admin session...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <span className="text-lg font-semibold">MapSocial admin</span>
            <Badge variant="secondary">Super admin</Badge>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href="/map">Open map</Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl space-y-8 px-6 py-10">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold">Manage the app</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as {user?.email}. Use these tools to correct accounts, remove content, and tell people about a change.
          </p>
        </div>

        {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
        {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
        {actionNote ? <p className="text-sm text-foreground">{actionNote}</p> : null}

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="space-y-2 p-6">
              <CardDescription>People</CardDescription>
              <CardTitle className="text-4xl">{counts.users}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="space-y-2 p-6">
              <CardDescription>Saved places</CardDescription>
              <CardTitle className="text-4xl">{counts.locations}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="space-y-2 p-6">
              <CardDescription>Sellzone ads</CardDescription>
              <CardTitle className="text-4xl">{counts.ads}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="people" className="space-y-6">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 md:grid-cols-3 xl:grid-cols-6">
            <TabsTrigger value="people" className="px-4 py-2">People</TabsTrigger>
            <TabsTrigger value="places" className="px-4 py-2">Places</TabsTrigger>
            <TabsTrigger value="ads" className="px-4 py-2">Ads</TabsTrigger>
            <TabsTrigger value="reports" className="px-4 py-2">Reports</TabsTrigger>
            <TabsTrigger value="notices" className="px-4 py-2">Notices</TabsTrigger>
            <TabsTrigger value="errors" className="px-4 py-2">Errors</TabsTrigger>
          </TabsList>

          <TabsContent value="people">
            <Card>
              <CardHeader className="space-y-3 p-6">
                <CardTitle>People</CardTitle>
                <CardDescription>
                  Correct a name or email when someone asks. Revoke sessions after a security concern. Suspend an account that breaks the terms. Delete an account when someone asks for their data to be removed.
                </CardDescription>
                <div className="space-y-2">
                  <Label htmlFor="people-search">Search</Label>
                  <Input
                    id="people-search"
                    value={userQuery}
                    onChange={(event) => {
                      setUserQuery(event.target.value)
                      setUserPage(0)
                    }}
                    placeholder="Search by name, email, or contact"
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-4 px-6 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Name</TableHead>
                      <TableHead className="px-4">Email</TableHead>
                      <TableHead className="px-4">Contact</TableHead>
                      <TableHead className="px-4">Role</TableHead>
                      <TableHead className="px-4">Status</TableHead>
                      <TableHead className="px-4">Last sign-in</TableHead>
                      <TableHead className="px-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleUsers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="px-4 text-muted-foreground">No matching people.</TableCell>
                      </TableRow>
                    ) : visibleUsers.map((profile) => {
                      const isSelf = profile.id === user?.id
                      const busy = busyId === profile.id
                      const suspended = isSuspended(profile.banned_until)
                      return (
                        <TableRow key={profile.id}>
                          <TableCell className="px-4 py-4">{profile.name || "—"}</TableCell>
                          <TableCell className="px-4 py-4">{profile.email || "—"}</TableCell>
                          <TableCell className="px-4 py-4">{profile.contact || "—"}</TableCell>
                          <TableCell className="px-4 py-4">{profile.role || "user"}</TableCell>
                          <TableCell className="px-4 py-4">{suspended ? "Suspended" : "Active"}</TableCell>
                          <TableCell className="px-4 py-4">{formatWhen(profile.last_sign_in_at)}</TableCell>
                          <TableCell className="space-x-2 px-4 py-4 text-right">
                            <Button variant="outline" size="sm" disabled={busy} onClick={() => openEdit(profile)}>Edit</Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy || isSelf}
                              onClick={() => runAction(
                                profile.id,
                                `/api/admin/users/${profile.id}/revoke`,
                                { method: "POST" },
                                `Sign ${profile.email || "this person"} out of every device?`
                              )}
                            >
                              Sign out
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy || isSelf}
                              onClick={() => runAction(
                                profile.id,
                                `/api/admin/users/${profile.id}/suspend`,
                                { method: "POST", body: JSON.stringify({ suspended: !suspended }) },
                                suspended
                                  ? `Restore ${profile.email || "this person"}?`
                                  : `Suspend ${profile.email || "this person"}? They will not be able to sign in.`
                              )}
                            >
                              {suspended ? "Restore" : "Suspend"}
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={busy || isSelf}
                              onClick={() => runAction(
                                profile.id,
                                `/api/admin/users/${profile.id}`,
                                { method: "DELETE" },
                                `Delete ${profile.email || "this person"} and their places, ads, and messages? This follows a deletion request.`
                              )}
                            >
                              Delete
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">
                    Showing {userRangeStart}–{userRangeEnd} of {filteredUsers.length}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={currentUserPage === 0} onClick={() => setUserPage((page) => Math.max(0, page - 1))}>
                      Previous
                    </Button>
                    <Button variant="outline" size="sm" disabled={currentUserPage + 1 >= userPageCount} onClick={() => setUserPage((page) => page + 1)}>
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="places">
            <Card>
              <CardHeader className="space-y-3 p-6">
                <CardTitle>Places</CardTitle>
                <CardDescription>
                  Make a place private when it should not be public. Delete a place that breaks the terms or exposes someone without permission.
                </CardDescription>
                <Input value={locationQuery} onChange={(event) => setLocationQuery(event.target.value)} placeholder="Search place, owner, or visibility" />
              </CardHeader>
              <CardContent className="px-6 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Place</TableHead>
                      <TableHead className="px-4">Owner</TableHead>
                      <TableHead className="px-4">Visibility</TableHead>
                      <TableHead className="px-4">Created</TableHead>
                      <TableHead className="px-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLocations.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="px-4 text-muted-foreground">No matching places.</TableCell>
                      </TableRow>
                    ) : filteredLocations.map((location) => {
                      const busy = busyId === location.id
                      return (
                        <TableRow key={location.id}>
                          <TableCell className="px-4 py-4">{location.name}</TableCell>
                          <TableCell className="px-4 py-4">{ownerLabel(location.users)}</TableCell>
                          <TableCell className="px-4 py-4">{location.visibility}</TableCell>
                          <TableCell className="px-4 py-4">{formatWhen(location.created_at)}</TableCell>
                          <TableCell className="space-x-2 px-4 py-4 text-right">
                            {location.visibility !== "private" ? (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={() => runAction(
                                  location.id,
                                  `/api/admin/locations/${location.id}`,
                                  { method: "PATCH", body: JSON.stringify({ visibility: "private" }) },
                                  `Make "${location.name}" private so only the owner can see it?`
                                )}
                              >
                                Make private
                              </Button>
                            ) : null}
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={busy}
                              onClick={() => runAction(
                                location.id,
                                `/api/admin/locations/${location.id}`,
                                { method: "DELETE" },
                                `Delete "${location.name}"? This removes it for everyone.`
                              )}
                            >
                              Delete
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ads">
            <Card>
              <CardHeader className="space-y-3 p-6">
                <CardTitle>Sellzone ads</CardTitle>
                <CardDescription>
                  Remove an ad that breaks the terms, lists something unsafe, or should no longer be shown. Bids and messages on that ad are removed with it.
                </CardDescription>
                <Input value={adQuery} onChange={(event) => setAdQuery(event.target.value)} placeholder="Search title, owner, or status" />
              </CardHeader>
              <CardContent className="px-6 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Ad</TableHead>
                      <TableHead className="px-4">Owner</TableHead>
                      <TableHead className="px-4">Status</TableHead>
                      <TableHead className="px-4">Visibility</TableHead>
                      <TableHead className="px-4">Ends</TableHead>
                      <TableHead className="px-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAds.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="px-4 text-muted-foreground">No matching ads.</TableCell>
                      </TableRow>
                    ) : filteredAds.map((product) => {
                      const busy = busyId === product.id
                      return (
                        <TableRow key={product.id}>
                          <TableCell className="px-4 py-4">
                            <Link href={`/sellzone/${product.id}`} className="underline underline-offset-4">{product.title}</Link>
                          </TableCell>
                          <TableCell className="px-4 py-4">{ownerLabel(product.users)}</TableCell>
                          <TableCell className="px-4 py-4">{product.status}</TableCell>
                          <TableCell className="px-4 py-4">{product.visibility}</TableCell>
                          <TableCell className="px-4 py-4">{formatWhen(product.expires_at)}</TableCell>
                          <TableCell className="px-4 py-4 text-right">
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={busy}
                              onClick={() => runAction(
                                product.id,
                                `/api/admin/products/${product.id}`,
                                { method: "DELETE" },
                                `Remove the ad "${product.title}"?`
                              )}
                            >
                              Remove
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="reports">
            <Card>
              <CardHeader className="space-y-3 p-6">
                <CardTitle>Reports</CardTitle>
                <CardDescription>
                  Review reports from people using the app. Dismiss one that needs no action. Suspend the person, or remove the place or ad, when it breaks the terms.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-6 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Reported</TableHead>
                      <TableHead className="px-4">From</TableHead>
                      <TableHead className="px-4">Reason</TableHead>
                      <TableHead className="px-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reports.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="px-4 text-muted-foreground">No open reports.</TableCell>
                      </TableRow>
                    ) : reports.map((report) => {
                      const busy = busyId === report.id
                      const reporter = report.reporter?.name || report.reporter?.email || "Someone"
                      return (
                        <TableRow key={report.id}>
                          <TableCell className="px-4 py-4">
                            <div className="font-medium">{report.targetLabel}</div>
                            <div className="text-xs capitalize text-muted-foreground">{report.targetType}</div>
                          </TableCell>
                          <TableCell className="px-4 py-4">{reporter}</TableCell>
                          <TableCell className="max-w-xs px-4 py-4 text-sm">{report.reason}</TableCell>
                          <TableCell className="space-x-2 px-4 py-4 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => runAction(report.id, `/api/admin/reports/${report.id}`, { method: "PATCH", body: JSON.stringify({ status: "dismissed" }) }, "Dismiss this report?")}
                            >
                              Dismiss
                            </Button>
                            {report.subjectUserId ? (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy || report.subjectUserId === user?.id}
                                onClick={() => handleReport(report, "suspend")}
                              >
                                Suspend
                              </Button>
                            ) : null}
                            {report.targetType === "location" || report.targetType === "product" || report.targetType === "comment" || report.targetType === "review" ? (
                              <Button variant="destructive" size="sm" disabled={busy} onClick={() => handleReport(report, "remove")}>
                                Remove
                              </Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notices">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader className="space-y-3 p-6">
                  <CardTitle>Send a notice</CardTitle>
                  <CardDescription>
                    Use this for a security alert, a privacy update, or a change to the terms. It appears in each person’s notification bell. Email is delivered only when email sending is configured.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 px-6 pb-6">
                  <div className="space-y-2">
                    <Label htmlFor="notice-audience">Send to</Label>
                    <select
                      id="notice-audience"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={noticeUserId}
                      onChange={(event) => setNoticeUserId(event.target.value)}
                    >
                      <option value="all">Everyone</option>
                      {profiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.name || profile.email || profile.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notice-message">Message</Label>
                    <Textarea
                      id="notice-message"
                      value={notice}
                      onChange={(event) => setNotice(event.target.value)}
                      placeholder="The privacy policy was updated. Please read it before you continue."
                      className="min-h-32"
                    />
                  </div>
                  <Button onClick={sendNotice} disabled={sendingNotice || notice.trim().length < 3}>
                    {sendingNotice ? "Sending..." : "Send notice"}
                  </Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="space-y-3 p-6">
                  <CardTitle>Recent notices</CardTitle>
                  <CardDescription>Each message is shown once, with how many people received it.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 px-6 pb-6">
                  {notices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No admin notices yet.</p>
                  ) : notices.map((item) => (
                    <div key={item.id} className="space-y-1 border-b pb-4 last:border-0">
                      <p className="text-sm">{item.message}</p>
                      <p className="text-xs text-muted-foreground">
                        Sent to {item.recipientCount} {item.recipientCount === 1 ? "person" : "people"} · {formatWhen(item.created_at)}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="errors">
            <Card>
              <CardHeader className="space-y-3 p-6">
                <CardTitle>Errors</CardTitle>
                <CardDescription>
                  Messages people were shown, and unexpected failures on the server. The newest 100 are kept here so you can see what went wrong.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 px-6 pb-6">
                {errorsNote ? <p className="text-sm text-destructive">{errorsNote}</p> : null}
                {!errorsNote && appErrors.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No errors recorded yet.</p>
                ) : appErrors.map((item) => (
                  <div key={item.id} className="space-y-1 border-b pb-4 last:border-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.source === "server" ? "destructive" : "secondary"}>{item.source}</Badge>
                      {item.status ? <Badge variant="outline">{item.status}</Badge> : null}
                      <span className="text-xs text-muted-foreground">{formatWhen(item.created_at)}</span>
                    </div>
                    <p className="text-sm">{item.message}</p>
                    {item.detail ? <p className="break-words text-xs text-muted-foreground">{item.detail}</p> : null}
                    <p className="text-xs text-muted-foreground">{errorWhere(item)}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Correct this account</DialogTitle>
              <DialogDescription>Updates the sign-in account and the profile name shown in the app.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input id="edit-name" value={editName} onChange={(event) => setEditName(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input id="edit-email" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button onClick={saveEdit} disabled={busyId !== null}>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  )
}
