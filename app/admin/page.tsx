"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Shield } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { isSuperAdminEmail } from "@/lib/admin"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

type AdminUser = {
  id: string
  name: string | null
  email: string | null
  created_at: string
  last_sign_in_at: string | null
  role: string | null
}

type LocationRow = {
  id: string
  name: string
  visibility: string
  created_at: string
}

type RouteRow = {
  id: string
  name: string
  visibility: string
  created_at: string
}

function formatWhen(value: string | null) {
  if (!value) return "—"
  return new Date(value).toLocaleString()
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
  const [routes, setRoutes] = useState<RouteRow[]>([])
  const [counts, setCounts] = useState({ users: 0, locations: 0, routes: 0 })
  const [loadError, setLoadError] = useState("")
  const [actionError, setActionError] = useState("")
  const [ready, setReady] = useState(false)
  const [editing, setEditing] = useState<AdminUser | null>(null)
  const [editName, setEditName] = useState("")
  const [editEmail, setEditEmail] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (isLoading) return
    if (!isAuthenticated || !isSuperAdminEmail(user?.email)) {
      router.replace("/admin/login")
      return
    }
    setReady(true)
  }, [isAuthenticated, isLoading, user, router])

  useEffect(() => {
    if (!ready) return

    const load = async () => {
      setLoadError("")
      const token = session?.access_token
      const [usersResult, locationsResult, routesResult, locationCount, routeCount] = await Promise.all([
        token
          ? fetch("/api/admin/users", { headers: { Authorization: `Bearer ${token}` } })
          : Promise.resolve(null),
        supabase.from("locations").select("id, name, visibility, created_at").order("created_at", { ascending: false }).limit(20),
        supabase.from("routes").select("id, name, visibility, created_at").order("created_at", { ascending: false }).limit(20),
        supabase.from("locations").select("*", { count: "exact", head: true }),
        supabase.from("routes").select("*", { count: "exact", head: true }),
      ])

      let userCount = 0
      if (!usersResult) {
        setLoadError("Missing admin session")
      } else if (!usersResult.ok) {
        const body = await usersResult.json().catch(() => ({}))
        setLoadError(typeof body.error === "string" ? body.error : "Failed to load users")
      } else {
        const users = (await usersResult.json()) as AdminUser[]
        setProfiles(users)
        userCount = users.length
      }

      if (locationsResult.error) setLoadError(locationsResult.error.message)
      else setLocations(locationsResult.data || [])

      if (routesResult.error) setLoadError(routesResult.error.message)
      else setRoutes(routesResult.data || [])

      setCounts({
        users: userCount,
        locations: locationCount.count || 0,
        routes: routeCount.count || 0,
      })
    }

    load()
  }, [ready, session?.access_token])

  const runAction = async (id: string, path: string, init: RequestInit, confirmMessage: string) => {
    if (!session?.access_token) return
    if (!window.confirm(confirmMessage)) return
    setActionError("")
    setBusyId(id)
    try {
      await adminRequest(path, session.access_token, init)
      const response = await fetch("/api/admin/users", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (response.ok) {
        const users = (await response.json()) as AdminUser[]
        setProfiles(users)
        setCounts((current) => ({ ...current, users: users.length }))
      }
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
      setProfiles((current) =>
        current.map((profile) =>
          profile.id === editing.id ? { ...profile, name: editName.trim(), email: editEmail.trim().toLowerCase() } : profile
        )
      )
      setEditing(null)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Request failed")
    } finally {
      setBusyId(null)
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
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <span className="font-semibold">Plink admin</span>
            <Badge variant="secondary">Super admin</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/map">Open map</Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="container space-y-6 py-8">
        <div>
          <h1 className="text-2xl font-semibold">Overview</h1>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>

        {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}
        {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Users</CardDescription>
              <CardTitle className="text-3xl">{counts.users}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Visible locations</CardDescription>
              <CardTitle className="text-3xl">{counts.locations}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Visible routes</CardDescription>
              <CardTitle className="text-3xl">{counts.routes}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>Update details, revoke sessions, or delete an account.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profiles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      No users yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  profiles.map((profile) => {
                    const isSelf = profile.id === user?.id
                    const busy = busyId === profile.id
                    return (
                      <TableRow key={profile.id}>
                        <TableCell>{profile.name || "—"}</TableCell>
                        <TableCell>{profile.email || "—"}</TableCell>
                        <TableCell>{profile.role || (isSuperAdminEmail(profile.email) ? "super_admin" : "user")}</TableCell>
                        <TableCell>{formatWhen(profile.last_sign_in_at)}</TableCell>
                        <TableCell>{formatWhen(profile.created_at)}</TableCell>
                        <TableCell className="space-x-2 text-right">
                          <Button variant="outline" size="sm" disabled={busy} onClick={() => openEdit(profile)}>
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy || isSelf}
                            onClick={() =>
                              runAction(
                                profile.id,
                                `/api/admin/users/${profile.id}/revoke`,
                                { method: "POST" },
                                `Revoke all sessions for ${profile.email || "this user"}? They will be signed out.`
                              )
                            }
                          >
                            Revoke
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={busy || isSelf}
                            onClick={() =>
                              runAction(
                                profile.id,
                                `/api/admin/users/${profile.id}`,
                                { method: "DELETE" },
                                `Delete ${profile.email || "this user"}? Their locations and routes will be removed.`
                              )
                            }
                          >
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit user</DialogTitle>
              <DialogDescription>Changes apply to the auth account and the profile.</DialogDescription>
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

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Locations</CardTitle>
              <CardDescription>Locations this account is allowed to read.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Visibility</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {locations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-muted-foreground">
                        None visible.
                      </TableCell>
                    </TableRow>
                  ) : (
                    locations.map((location) => (
                      <TableRow key={location.id}>
                        <TableCell>{location.name}</TableCell>
                        <TableCell>{location.visibility}</TableCell>
                        <TableCell>{formatWhen(location.created_at)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Routes</CardTitle>
              <CardDescription>Routes this account is allowed to read.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Visibility</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {routes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-muted-foreground">
                        None visible.
                      </TableCell>
                    </TableRow>
                  ) : (
                    routes.map((route) => (
                      <TableRow key={route.id}>
                        <TableCell>{route.name}</TableCell>
                        <TableCell>{route.visibility}</TableCell>
                        <TableCell>{formatWhen(route.created_at)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
