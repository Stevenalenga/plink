import type React from "react"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-gradient-to-b from-background to-muted">
      {children}
    </div>
  )
}
