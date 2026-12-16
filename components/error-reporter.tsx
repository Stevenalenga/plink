"use client"

import { useEffect } from "react"
import { notifyError } from "@/hooks/use-toast"
import { rawErrorMessage } from "@/lib/error-manager"

function isAbort(error: unknown) {
  return error instanceof Error && error.name === "AbortError"
}

/** Shows a clear message when a failure escapes a screen, and the toast records it. */
export function ErrorReporter() {
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isAbort(event.reason)) return
      const raw = rawErrorMessage(event.reason)
      if (!raw || /ResizeObserver loop/i.test(raw)) return
      notifyError("Something went wrong", event.reason)
    }

    window.addEventListener("unhandledrejection", onRejection)
    return () => window.removeEventListener("unhandledrejection", onRejection)
  }, [])

  return null
}
