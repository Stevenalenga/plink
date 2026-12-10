"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ModeToggle } from "@/components/mode-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { LogIn } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { useUser } from "@/hooks/use-user"
import { isSuperAdminEmail } from "@/lib/admin"
import { personName } from "@/lib/person-name"
import { NotificationBell } from "@/components/notification-bell"

export function Header() {
  const pathname = usePathname()
  const { user, isAuthenticated, isLoading } = useUser()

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
