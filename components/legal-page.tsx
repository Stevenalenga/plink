import type React from "react"
import Link from "next/link"

export function LegalPage({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted">
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <Link href="/landing" className="text-sm text-muted-foreground hover:text-foreground">
          Back to home
        </Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated 10 December 2026</p>
        <div className="mt-8 space-y-8 text-sm leading-7">{children}</div>
      </main>
    </div>
  )
}

export function LegalSection({
  title,
  id,
  children,
}: {
  title: string
  id?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-8 space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="space-y-3 text-muted-foreground">{children}</div>
    </section>
  )
}
