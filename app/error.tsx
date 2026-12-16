"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { userFacingMessage } from "@/lib/error-manager"
import { reportShownError } from "@/lib/report-error"

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportShownError({
      message: userFacingMessage(error),
      detail: error.digest ? `${error.message}\ndigest:${error.digest}` : error.message,
      path: window.location.pathname,
    })
  }, [error])

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground">{userFacingMessage(error)}</p>
      <Button onClick={() => reset()}>Try again</Button>
    </div>
  )
}
