"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ModeToggle } from "@/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { LogIn, Menu, MessageCircle, X } from "lucide-react"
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
  const [menuOpen, setMenuOpen] = useState(false)
  const links = [
    { href: "/map", label: "Map", active: pathname === "/map" },
    { href: "/explore", label: "Explore", active: pathname === "/explore" },
    { href: "/sellzone", label: "Sellzone", active: pathname.startsWith("/sellzone") },
    ...(isSuperAdminEmail(user?.email)
      ? [{ href: "/admin", label: "Admin", active: pathname.startsWith("/admin") }]
      : []),
  ]

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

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
    <header className="relative z-50 border-b bg-background pt-[env(safe-area-inset-top)]">
      <div className="container flex h-16 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/map" className="flex min-w-0 items-center gap-2">
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="truncate text-lg font-bold sm:text-xl">MapSocial</span>
          </Link>
        </div>
        <nav className="hidden md:flex items-center gap-6">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`text-sm font-medium transition-colors ${
                link.active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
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
                <>
                  <Button asChild variant="outline" size="icon" className="sm:hidden" aria-label="Login">
                    <Link href="/login">
                      <LogIn className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                    <Link href="/login">
                      <LogIn className="mr-2 h-4 w-4" />
                      Login
                    </Link>
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {menuOpen ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[70] md:hidden"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
          <nav className="absolute inset-x-0 top-full z-[80] border-b bg-background p-2 shadow-lg md:hidden">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`block rounded-md px-3 py-3 text-base font-medium ${
                  link.active ? "bg-accent text-foreground" : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </>
      ) : null}
    </header>
  )
}
