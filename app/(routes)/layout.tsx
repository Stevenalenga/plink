import type React from "react"
import { Header } from "@/components/header"

export default function RoutesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Header />
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  )
}
