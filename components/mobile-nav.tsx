"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Compass, LogIn, Map, MessageCircle, Store, UserRound } from "lucide-react"
import { useUser } from "@/hooks/use-user"
import { useConversations } from "@/components/chat/conversations-provider"
import { cn } from "@/lib/utils"

export function MobileNav() {
  const pathname = usePathname()
  const { isAuthenticated } = useUser()
  const { unreadMessages } = useConversations()

  const items = [
    { href: "/map", label: "Map", icon: Map, active: pathname === "/" || pathname === "/map" },
    { href: "/explore", label: "Explore", icon: Compass, active: pathname.startsWith("/explore") },
    { href: "/sellzone", label: "Sellzone", icon: Store, active: pathname.startsWith("/sellzone") },
    ...(isAuthenticated
      ? [
          {
            href: "/messages",
            label: "Messages",
            icon: MessageCircle,
            active: pathname.startsWith("/messages"),
            badge: unreadMessages,
          },
          { href: "/profile", label: "Profile", icon: UserRound, active: pathname.startsWith("/profile"), badge: 0 },
        ]
      : [{ href: "/login", label: "Log in", icon: LogIn, active: pathname.startsWith("/login"), badge: 0 }]),
  ]

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <ul className={cn("grid", items.length === 5 ? "grid-cols-5" : "grid-cols-4")}>
        {items.map((item) => {
          const Icon = item.icon
          const badge = item.badge ?? 0
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "relative flex h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium",
                  item.active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate">{item.label}</span>
                {badge > 0 ? (
                  <span className="absolute right-[calc(50%-1.35rem)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none text-destructive-foreground">
                    {badge > 9 ? "9+" : badge}
                  </span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
