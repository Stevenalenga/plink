"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useUser } from "@/hooks/use-user"

export function GoogleAuthButton({ label }: { label: string }) {
  const { signInWithGoogle } = useUser()
  const [pending, setPending] = useState(false)

  const start = async () => {
    setPending(true)
    try {
      await signInWithGoogle()
    } catch {
      setPending(false)
    }
  }

  return (
    <Button type="button" variant="outline" className="w-full" onClick={start} disabled={pending}>
      <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.86c2.26-2.08 3.58-5.15 3.58-8.65z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.86-3c-1.07.72-2.44 1.15-4.09 1.15-3.14 0-5.8-2.12-6.75-4.97H1.26v3.09A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.25 14.27A7.21 7.21 0 0 1 4.87 12c0-.79.14-1.55.38-2.27V6.64H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.36l3.99-3.09z" />
        <path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.26 6.64l3.99 3.09C6.2 6.89 8.86 4.77 12 4.77z" />
      </svg>
      {pending ? "Opening Google..." : label}
    </Button>
  )
}
