"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BrandMark } from "@/components/brand-mark"
import { supabase } from "@/lib/supabase"
import { isSuperAdminEmail } from "@/lib/admin"
import { beginFreshSignIn, takeFreshSignIn } from "@/lib/session-lifetime"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default function AdminLoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const { user, isAuthenticated, isLoading: authLoading } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && isAuthenticated && isSuperAdminEmail(user?.email)) {
      router.replace("/admin")
    }
  }, [authLoading, isAuthenticated, user, router])

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault()
    setError("")
    setIsLoading(true)

    try {
      beginFreshSignIn()
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (signInError) {
        takeFreshSignIn()
        setError(signInError.message)
        return
      }

      if (!isSuperAdminEmail(data.user?.email)) {
        takeFreshSignIn()
        await supabase.auth.signOut()
        setError("This account is not a super admin.")
        return
      }

      router.replace("/admin")
    } catch {
      takeFreshSignIn()
      setError("Login failed. Try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-full flex-1 items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <BrandMark className="mx-auto mb-4 h-12 w-12" />
          <CardTitle className="text-2xl">MapSocial admin</CardTitle>
          <CardDescription>Sign in with the super admin account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Signing in..." : "Sign in"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            <Link href="/map" className="underline underline-offset-4 hover:text-foreground">
              Back to the map
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
