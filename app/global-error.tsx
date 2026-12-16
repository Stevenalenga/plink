"use client"

import { useEffect } from "react"
import { userFacingMessage } from "@/lib/error-manager"
import { reportShownError } from "@/lib/report-error"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportShownError({
      message: "Something went wrong. Please try again.",
      detail: error.digest ? `${error.message}\ndigest:${error.digest}` : error.message,
      path: window.location.pathname,
    })
  }, [error])

  return (
    <html lang="en">
      <body style={{ fontFamily: "sans-serif", margin: 0 }}>
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px", padding: "24px", textAlign: "center" }}>
          <h1 style={{ fontSize: "24px", margin: 0 }}>Something went wrong</h1>
          <p style={{ maxWidth: "28rem", color: "#52525b" }}>{userFacingMessage(error)}</p>
          <button type="button" onClick={() => reset()} style={{ padding: "8px 16px" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  )
}
