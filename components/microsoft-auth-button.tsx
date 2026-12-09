"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useUser } from "@/hooks/use-user"

export function MicrosoftAuthButton({ label }: { label: string }) {
  const { signInWithMicrosoft } = useUser()
  const [pending, setPending] = useState(false)

  const start = async () => {
    setPending(true)
    try {
      await signInWithMicrosoft()
    } catch {
      setPending(false)
    }
  }

  return (
    <Button type="button" variant="outline" className="w-full" onClick={start} disabled={pending}>
      <svg className="mr-2 h-4 w-4" viewBox="0 0 23 23" aria-hidden="true">
        <path fill="#f35325" d="M1 1h10v10H1z" />
        <path fill="#81bc06" d="M12 1h10v10H12z" />
        <path fill="#05a6f0" d="M1 12h10v10H1z" />
        <path fill="#ffba08" d="M12 12h10v10H12z" />
      </svg>
      {pending ? "Opening Microsoft..." : label}
    </Button>
  )
}
