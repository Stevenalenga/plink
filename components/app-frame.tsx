"use client"

import { usePathname } from "next/navigation"
import { ConversationsProvider } from "@/components/chat/conversations-provider"
import { MobileNav } from "@/components/mobile-nav"
import { cn } from "@/lib/utils"

const appPaths = ["/map", "/explore", "/sellzone", "/messages", "/profile", "/search", "/followers", "/following", "/users", "/routes"]

function showsMobileNav(pathname: string) {
  return pathname === "/" || appPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const appNav = showsMobileNav(pathname)

  return (
    <ConversationsProvider active={appNav} inInbox={pathname === "/messages"}>
      <div
        className={cn(
          "grid h-dvh grid-rows-[minmax(0,1fr)_auto]",
          appNav && "max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))]"
        )}
      >
        {children}
      </div>
      {appNav ? <MobileNav /> : null}
    </ConversationsProvider>
  )
}
