"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useUser } from "@/hooks/use-user"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { isSuperAdminEmail } from "@/lib/admin"
import { consumeExpiredSessionNotice } from "@/lib/session-lifetime"
import { BrandMark } from "@/components/brand-mark"
import { GoogleAuthButton } from "@/components/google-auth-button"
import { MicrosoftAuthButton } from "@/components/microsoft-auth-button"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [sessionExpired, setSessionExpired] = useState(false)
  const { signIn, isAuthenticated, user } = useUser()
  const router = useRouter()
  const { toast } = useToast()

  // Redirect if already logged in
  useEffect(() => {
    if (isAuthenticated) {
      router.push(isSuperAdminEmail(user?.email) ? "/admin" : "/map")
    }
  }, [isAuthenticated, user, router])

  useEffect(() => {
    setSessionExpired(consumeExpiredSessionNotice())
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    try {
      await signIn(email, password)
      const { data } = await supabase.auth.getUser()
      router.push(isSuperAdminEmail(data.user?.email) ? "/admin" : "/map")
    } catch (error) {
      // Error is handled in the signIn function
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 items-center justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Back to Home Button */}
        <div className="mb-4">
          <Link href="/landing">
            <Button variant="ghost" size="sm" className="gap-2">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Home
            </Button>
          </Link>
        </div>

        <Card className="w-full">
          <CardHeader className="text-center">
            <BrandMark className="mx-auto mb-4 h-12 w-12" />
            <CardTitle className="text-2xl">Welcome to MapSocial</CardTitle>
            <CardDescription>Sign in to your account</CardDescription>
          </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4 mt-4">
            {sessionExpired ? (
              <p className="text-sm text-destructive">Your session expired after 24 hours away. Sign in again.</p>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Logging in..." : "Login"}
            </Button>
            <div className="relative py-1 text-center text-xs text-muted-foreground">
              <span className="bg-card px-2">or</span>
            </div>
            <GoogleAuthButton label="Continue with Google" />
            <MicrosoftAuthButton label="Continue with Microsoft" />
          </form>
        </CardContent>
        <CardFooter className="flex flex-col">
          <p className="text-center text-sm text-muted-foreground mt-4">
            Don't have an account?{" "}
            <Link href="/signup" className="underline underline-offset-4 hover:text-primary">
              Sign Up
            </Link>
          </p>
          <p className="text-center text-sm text-muted-foreground mt-2">
            By continuing, you agree to our{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-primary">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy-policy" className="underline underline-offset-4 hover:text-primary">
              Privacy Policy
            </Link>
            .
          </p>
        </CardFooter>
        </Card>
      </div>
    </div>
  )
}
