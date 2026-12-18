import type React from "react"
import type { Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { UserProvider } from "@/components/user-provider"
import { ErrorReporter } from "@/components/error-reporter"
import { Toaster } from "@/components/ui/toaster"
import { SiteFooter } from "@/components/site-footer"
import { AppFrame } from "@/components/app-frame"
import { ChatWidget } from "@/components/chat-widget"
import { NEXT_PUBLIC_GOOGLE_MAPS_API_KEY } from "@/app/env"

const inter = Inter({ subsets: ["latin"] })

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export const metadata = {
  title: "MapSocial - Share and discover locations",
  description: "A social platform for sharing and discovering locations and routes with friends and followers",
  generator: 'v0.dev',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <UserProvider>
            <AppFrame>
              <div className="h-full min-h-0 overflow-y-auto">{children}</div>
              <SiteFooter />
            </AppFrame>
            <ErrorReporter />
            <Toaster />
            <ChatWidget />
          </UserProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
