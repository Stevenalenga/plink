"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ModeToggle } from "@/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { LogIn, MessageCircle } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { useUser } from "@/hooks/use-user"
import { isSuperAdminEmail } from "@/lib/admin"
import { personName } from "@/lib/person-name"
import { NotificationBell } from "@/components/notification-bell"
import { api } from "@/lib/api"
import { useEffect, useState } from "react"

export function Header() {
  const pathname = usePathname()
  const { user, isAuthenticated, isLoading } = useUser()
  const [unreadMessages, setUnreadMessages] = useState(0)

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadMessages(0)
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        const data = await api("/api/conversations")
        if (!cancelled) setUnreadMessages(data.unread || 0)
      } catch {
        if (!cancelled) setUnreadMessages(0)
      }
    }
    load()
    const interval = window.setInterval(load, 30000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [isAuthenticated])

  return (
    <header className="border-b">
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-2">
          <Link href="/map" className="flex items-center gap-2">
            <BrandMark className="h-8 w-8" />
            <span className="text-xl font-bold">MapSocial</span>
          </Link>
        </div>
        <nav className="hidden md:flex items-center gap-6">
          <Link
            href="/map"
            className={`text-sm font-medium transition-colors ${
              pathname === "/map" ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Map
          </Link>
          <Link
            href="/explore"
            className={`text-sm font-medium transition-colors ${
              pathname === "/explore" ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Explore
          </Link>
          <Link
            href="/sellzone"
            className={`text-sm font-medium transition-colors ${
              pathname.startsWith("/sellzone") ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sellzone
          </Link>
          {isSuperAdminEmail(user?.email) ? (
            <Link
              href="/admin"
              className={`text-sm font-medium transition-colors ${
                pathname.startsWith("/admin") ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Admin
            </Link>
          ) : null}
        </nav>
        <div className="flex items-center gap-4">
          {isAuthenticated ? (
            <Button asChild variant="ghost" size="icon" className="relative" aria-label="Messages">
              <Link href="/messages">
                <MessageCircle className="h-5 w-5" />
                {unreadMessages > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">
                    {unreadMessages > 9 ? "9+" : unreadMessages}
                  </span>
                ) : null}
              </Link>
            </Button>
          ) : null}
          <NotificationBell />
          <ModeToggle />
          {!isLoading && (
            <>
              {isAuthenticated ? (
                <Link href="/profile">
                  <Avatar>
                    <AvatarImage
                      src={user?.user_metadata?.avatar_url || "/placeholder.svg"}
                      alt={personName(user?.user_metadata, user?.email)}
                    />
                    <AvatarFallback>
                      {personName(user?.user_metadata, user?.email).charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                </Link>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href="/login">
                    <LogIn className="h-4 w-4 mr-2" />
                    Login
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  )
}
