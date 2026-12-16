"use client"

import { FormEvent, useEffect, useState, type ReactNode } from "react"
import { Ban, Flag, VolumeX } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export type ReportTarget = {
  type: "user" | "location" | "product" | "message" | "comment" | "review"
  id: string
  title: string
}

function IconTip({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={pressed}
          onClick={onClick}
          className={pressed ? "rounded-full bg-primary p-2 text-primary-foreground" : "rounded-full bg-muted p-2 text-muted-foreground hover:text-foreground"}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function ReportDialog({
  target,
  onOpenChange,
}: {
  target: ReportTarget | null
  onOpenChange: (open: boolean) => void
}) {
  const [reason, setReason] = useState("")
  const [error, setError] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setReason("")
    setError("")
    setSent(false)
  }, [target?.type, target?.id])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!target) return
    setBusy(true)
    setError("")
    try {
      await api("/api/safety", {
        method: "POST",
        body: JSON.stringify({ targetType: target.type, targetId: target.id, reason: reason.trim() }),
      })
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The report could not be sent.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report {target?.title || "this"}</DialogTitle>
          <DialogDescription>Administrators can see this report. The other person is not told.</DialogDescription>
        </DialogHeader>
        {sent ? (
          <p className="text-sm">The report was sent.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="What happened?"
              aria-label="Report"
              maxLength={500}
              className="min-h-24"
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" disabled={busy || reason.trim().length < 1}>Send report</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function PersonControls({
  userId,
  name,
  onReport,
}: {
  userId: string
  name: string
  onReport?: () => void
}) {
  const [blocked, setBlocked] = useState(false)
  const [muted, setMuted] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    api("/api/safety")
      .then((data) => {
        if (cancelled) return
        const id = userId.toLowerCase()
        setBlocked(Array.isArray(data.blocked) && data.blocked.some((item: string) => item.toLowerCase() === id))
        setMuted(Array.isArray(data.muted) && data.muted.some((item: string) => item.toLowerCase() === id))
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [userId])

  const toggleBlock = async () => {
    if (!blocked && !window.confirm(`Block ${name}? You will not see their places or ads, and neither of you can message or follow the other.`)) return
    const next = !blocked
    setBlocked(next)
    if (next) setMuted(false)
    try {
      await api(`/api/safety/blocks/${userId}`, { method: next ? "POST" : "DELETE" })
    } catch {
      setBlocked(!next)
    }
  }

  const toggleMute = async () => {
    const next = !muted
    setMuted(next)
    try {
      await api(`/api/safety/mutes/${userId}`, { method: next ? "POST" : "DELETE" })
    } catch {
      setMuted(!next)
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex items-center justify-center gap-2">
        <IconTip label={blocked ? `Unblock ${name}` : `Block ${name}`} pressed={blocked} onClick={() => void toggleBlock()}>
          <Ban className="h-4 w-4" />
        </IconTip>
        <IconTip label={muted ? `Unmute ${name}` : `Mute ${name}`} pressed={muted} onClick={() => void toggleMute()}>
          <VolumeX className="h-4 w-4" />
        </IconTip>
        <IconTip label={`Report ${name}`} onClick={() => onReport ? onReport() : setReportOpen(true)}>
          <Flag className="h-4 w-4" />
        </IconTip>
      </div>
      {onReport ? null : (
        <ReportDialog
          target={reportOpen ? { type: "user", id: userId, title: name } : null}
          onOpenChange={(open) => { if (!open) setReportOpen(false) }}
        />
      )}
    </TooltipProvider>
  )
}
