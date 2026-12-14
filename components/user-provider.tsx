"use client"

import type React from "react"

import { createContext, useContext, useState, useEffect, useRef } from "react"
import type { Session, User } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"
import { beginFreshSignIn, clearSessionVisit, markExpiredSessionNotice, rememberSessionVisit, sessionVisitExpired, takeFreshSignIn } from "@/lib/session-lifetime"
import { useToast } from "@/hooks/use-toast"

function isAuthHandoff() {
  return window.location.pathname.startsWith("/auth/")
}

function leaveAfterExpiry() {
  const path = window.location.pathname
  const stay =
    path === "/" ||
    path.startsWith("/landing") ||
    path.startsWith("/login") ||
    path.startsWith("/signup") ||
    path.startsWith("/forgot-password") ||
    path.startsWith("/reset-password") ||
    path.startsWith("/terms") ||
    path.startsWith("/privacy-policy") ||
    path.startsWith("/auth/") ||
    path.startsWith("/admin/login")
  if (!stay) {
    markExpiredSessionNotice()
    window.location.assign("/login")
  }
}

type UserContextType = {
  user: User | null
  session: Session | null
  isAuthenticated: boolean
  isLoading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  signInWithMicrosoft: () => Promise<void>
  signUp: (email: string, password: string, name: string) => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
}

const UserContext = createContext<UserContextType | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { toast } = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const userIdRef = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    let idleSignOutStarted = false

    const expireIdleSession = async () => {
      if (idleSignOutStarted) return
      idleSignOutStarted = true
      clearSessionVisit()
      setSession(null)
      setUser(null)
      userIdRef.current = null
      setIsLoading(false)
      await supabase.auth.signOut({ scope: "local" })
      if (!active) return
      toastRef.current({
        title: "Session expired",
        description: "Sign in again. A visit keeps you signed in for 24 hours.",
      })
      leaveAfterExpiry()
    }

    const acceptSession = (next: Session, userRecord: User = next.user) => {
      if (isAuthHandoff()) {
        rememberSessionVisit(next.user.id)
      } else if (sessionVisitExpired(next.user.id)) {
        void expireIdleSession()
        return
      } else {
        rememberSessionVisit(next.user.id)
      }
      userIdRef.current = next.user.id
      setSession(next)
      setUser(userRecord)
      setIsLoading(false)
    }

    const validateSession = async () => {
      const { data: { session: stored } } = await supabase.auth.getSession()
      if (!active) return

      if (!stored) {
        setSession(null)
        setUser(null)
        userIdRef.current = null
        setIsLoading(false)
        return
      }

      if (!isAuthHandoff() && sessionVisitExpired(stored.user.id)) {
        await expireIdleSession()
        return
      }

      const { data, error } = await supabase.auth.getUser()
      if (!active) return

      const status = error && "status" in error ? error.status : undefined
      const rejected = status === 401 || status === 403 || (!error && !data.user)
      if (rejected) {
        clearSessionVisit()
        await supabase.auth.signOut({ scope: "local" })
        if (!active) return
        setSession(null)
        setUser(null)
        userIdRef.current = null
        setIsLoading(false)
        return
      }

      if (error) {
        acceptSession(stored)
        return
      }

      const { data: { session: current } } = await supabase.auth.getSession()
      if (!active) return
      acceptSession(current ?? stored, data.user)
    }

    validateSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_OUT") {
        clearSessionVisit()
        setUser(null)
        setSession(null)
        userIdRef.current = null
        setIsLoading(false)
        return
      }

      if (event === "SIGNED_IN" && nextSession) {
        const fresh = takeFreshSignIn() || isAuthHandoff()
        if (!fresh && sessionVisitExpired(nextSession.user.id)) {
          setSession(null)
          setUser(null)
          userIdRef.current = null
          setIsLoading(false)
          window.setTimeout(() => {
            void expireIdleSession()
          }, 0)
          return
        }
        rememberSessionVisit(nextSession.user.id)
        userIdRef.current = nextSession.user.id
        setSession(nextSession)
        setUser(nextSession.user)
        setIsLoading(false)
        return
      }

      if (!nextSession) {
        setSession(null)
        setUser(null)
        userIdRef.current = null
        setIsLoading(false)
        return
      }

      if (!isAuthHandoff() && sessionVisitExpired(nextSession.user.id)) {
        setSession(null)
        setUser(null)
        userIdRef.current = null
        setIsLoading(false)
        window.setTimeout(() => {
          void expireIdleSession()
        }, 0)
        return
      }

      if (event === "INITIAL_SESSION") rememberSessionVisit(nextSession.user.id)
      userIdRef.current = nextSession.user.id
      setSession(nextSession)
      setUser(nextSession.user)
      setIsLoading(false)
    })

    const onActivity = () => {
      const userId = userIdRef.current
      if (!userId || isAuthHandoff()) return
      if (sessionVisitExpired(userId)) {
        void expireIdleSession()
        return
      }
      rememberSessionVisit(userId)
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") onActivity()
    }

    const idleWatch = window.setInterval(() => {
      const userId = userIdRef.current
      if (!userId || isAuthHandoff()) return
      if (sessionVisitExpired(userId)) void expireIdleSession()
    }, 60_000)

    window.addEventListener("pointerdown", onActivity)
    window.addEventListener("keydown", onActivity)
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      active = false
      subscription.unsubscribe()
      window.clearInterval(idleWatch)
      window.removeEventListener("pointerdown", onActivity)
      window.removeEventListener("keydown", onActivity)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])

  const signIn = async (email: string, password: string) => {
    beginFreshSignIn()
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) takeFreshSignIn()

      if (error) {
        throw error
      }

      toast({
        title: "Logged in successfully",
        description: "Welcome back to MapSocial!",
      })
    } catch (error: any) {
      takeFreshSignIn()
      toast({
        title: "Login failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  const signInWithGoogle = async () => {
    const redirectTo = `${window.location.origin}/auth/callback`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: { prompt: "select_account" },
      },
    })
    if (error) {
      toast({
        title: "Google sign-in failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  const signInWithMicrosoft = async () => {
    const redirectTo = `${window.location.origin}/auth/callback`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "azure",
      options: {
        redirectTo,
        scopes: "email profile openid",
        queryParams: { prompt: "select_account" },
      },
    })
    if (error) {
      toast({
        title: "Microsoft sign-in failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  const signUp = async (email: string, password: string, name: string) => {
    beginFreshSignIn()
    try {
      const { error, data } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
          },
        },
      })

      if (error) {
        takeFreshSignIn()
        throw error
      }
      if (!data.session) takeFreshSignIn()

      // Create profile in profiles table
      if (data.user) {
        const { error: profileError } = await supabase.from("users").insert([
          {
            id: data.user.id,
            name,
            email,
            avatar_url: null,
          },
        ])

        if (profileError) {
          throw profileError
        }
      }

      toast({
        title: "Account created",
        description: "Welcome to MapSocial!",
      })
    } catch (error: any) {
      takeFreshSignIn()
      toast({
        title: "Signup failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  const signOut = async () => {
    try {
      clearSessionVisit()
      const { error } = await supabase.auth.signOut()

      if (error) {
        throw error
      }

      toast({
        title: "Logged out",
        description: "You have been logged out successfully",
      })
    } catch (error: any) {
      toast({
        title: "Logout failed",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  // Add password reset function
  const resetPassword = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (error) {
        throw error
      }

      toast({
        title: "Password reset email sent",
        description: "Check your email for a link to reset your password",
      })
    } catch (error: any) {
      toast({
        title: "Password reset failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  // Add update password function
  const updatePassword = async (password: string) => {
    try {
      const { error } = await supabase.auth.updateUser({
        password,
      })

      if (error) {
        throw error
      }

      toast({
        title: "Password updated",
        description: "Your password has been updated successfully",
      })
    } catch (error: any) {
      toast({
        title: "Password update failed",
        description: error.message,
        variant: "destructive",
      })
      throw error
    }
  }

  return (
    <UserContext.Provider
      value={{
        user,
        session,
        isAuthenticated: !!user,
        isLoading,
        signIn,
        signInWithGoogle,
        signInWithMicrosoft,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
      }}
    >
      {children}
    </UserContext.Provider>
  )
}

export const useUserContext = () => {
  const context = useContext(UserContext)

  if (!context) {
    throw new Error("useUserContext must be used within a UserProvider")
  }

  return context
}
