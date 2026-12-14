"use client"

import { FormEvent, useState, type ReactNode } from "react"
import { Bookmark, BookmarkCheck, MapPinned, Plus, Trash2, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

function IconTip({
  label,
  children,
  className,
  onClick,
  disabled,
  pressed,
  type = "button",
}: {
  label: string
  children: ReactNode
  className?: string
  onClick?: () => void
  disabled?: boolean
  pressed?: boolean
  type?: "button" | "submit"
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type={type}
          aria-label={label}
          title={label}
          className={className}
          onClick={onClick}
          disabled={disabled}
          aria-pressed={pressed}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export type BookmarkCollection = {
  id: string
  name: string
  locationIds: string[]
}

export function BookmarkPanel({
  collections,
  activeId,
  onShow,
  onCreate,
  onDelete,
  notice,
}: {
  collections: BookmarkCollection[]
  activeId: string | null
  onShow: (id: string | null) => void
  onCreate: (name: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  notice?: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const active = collections.find((collection) => collection.id === activeId) || null

  const create = async (event: FormEvent) => {
    event.preventDefault()
    const next = name.trim()
    if (!next) return
    setBusy(true)
    setError("")
    try {
      await onCreate(next)
      setName("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The collection could not be created.")
    } finally {
      setBusy(false)
    }
  }

  const openerLabel = active ? `Showing ${active.name}` : "Bookmarks"

  return (
    <TooltipProvider delayDuration={300}>
    <div className="pointer-events-auto mt-2 w-[min(20rem,calc(100vw-2rem))]">
      <IconTip
        label={openerLabel}
        onClick={() => setOpen((current) => !current)}
        pressed={open}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white/95 shadow-lg dark:bg-neutral-900/95"
      >
        <Bookmark className="h-4 w-4" />
      </IconTip>
      {open ? (
        <div className="mt-2 max-h-[min(18rem,calc(100dvh-18rem))] overflow-y-auto rounded-xl border border-border bg-white/95 p-3 shadow-lg dark:bg-neutral-900/95">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Collections</p>
            <IconTip label="Close" onClick={() => setOpen(false)} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
              <X className="h-4 w-4" />
            </IconTip>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">Show one collection on the map. These lists stay private to you.</p>
          {notice ? <p className="mb-3 text-xs text-destructive">{notice}</p> : null}
          <div className="space-y-2">
            {collections.map((collection) => {
              const showing = collection.id === activeId
              const showLabel = showing ? `Hide ${collection.name}` : `Show ${collection.name} on the map`
              return (
                <div key={collection.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{collection.name}</p>
                    <p className="text-xs text-muted-foreground">{collection.locationIds.length} saved</p>
                  </div>
                  <IconTip
                    label={showLabel}
                    pressed={showing}
                    onClick={() => onShow(showing ? null : collection.id)}
                    className={showing ? "rounded-full bg-primary p-2 text-primary-foreground" : "rounded-full bg-muted p-2 text-muted-foreground"}
                  >
                    <MapPinned className="h-4 w-4" />
                  </IconTip>
                  <IconTip
                    label={`Remove ${collection.name}`}
                    onClick={() => {
                      if (!window.confirm(`Remove the collection “${collection.name}”? The places stay on the map.`)) return
                      void onDelete(collection.id).catch((err) => {
                        setError(err instanceof Error ? err.message : "The collection could not be removed.")
                      })
                    }}
                    className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconTip>
                </div>
              )
            })}
          </div>
          <form onSubmit={create} className="mt-3 flex gap-2">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="New collection" aria-label="New collection" maxLength={40} />
            <IconTip label="Add collection" type="submit" disabled={busy || !name.trim()} className="rounded-full bg-primary p-2 text-primary-foreground disabled:opacity-50">
              <Plus className="h-4 w-4" />
            </IconTip>
          </form>
          {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
        </div>
      ) : null}
    </div>
    </TooltipProvider>
  )
}

export function BookmarkDialog({
  location,
  collections,
  onOpenChange,
  onToggle,
  onCreate,
}: {
  location: { id: string; name: string } | null
  collections: BookmarkCollection[]
  onOpenChange: (open: boolean) => void
  onToggle: (collectionId: string, locationId: string, saved: boolean) => Promise<void>
  onCreate: (name: string) => Promise<void>
}) {
  const [name, setName] = useState("")
  const [busyId, setBusyId] = useState("")
  const [error, setError] = useState("")

  const create = async (event: FormEvent) => {
    event.preventDefault()
    const next = name.trim()
    if (!next || !location) return
    setBusyId("new")
    setError("")
    try {
      await onCreate(next)
      setName("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The collection could not be created.")
    } finally {
      setBusyId("")
    }
  }

  return (
    <Dialog open={Boolean(location)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <TooltipProvider delayDuration={300}>
        <DialogHeader>
          <DialogTitle>Save {location?.name || "place"}</DialogTitle>
          <DialogDescription>
            Add this place to a collection or remove it. Favorites and Want to go are ready to use, and you can add your own.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {collections.map((collection) => {
            const saved = location ? collection.locationIds.includes(location.id) : false
            return (
              <div key={collection.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
                <span className="min-w-0 truncate text-sm">{collection.name}</span>
                <IconTip
                  label={saved ? `Remove from ${collection.name}` : `Add to ${collection.name}`}
                  pressed={saved}
                  disabled={!location || busyId === collection.id}
                  onClick={() => {
                    if (!location) return
                    setBusyId(collection.id)
                    setError("")
                    void onToggle(collection.id, location.id, saved)
                      .catch((err) => setError(err instanceof Error ? err.message : "The collection could not be updated."))
                      .finally(() => setBusyId(""))
                  }}
                  className={saved ? "rounded-full bg-primary p-2 text-primary-foreground" : "rounded-full bg-muted p-2 text-muted-foreground"}
                >
                  {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                </IconTip>
              </div>
            )
          })}
        </div>
        <form onSubmit={create} className="flex gap-2">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="New collection" aria-label="New collection" maxLength={40} />
          <IconTip label="Add collection" type="submit" disabled={busyId === "new" || !name.trim()} className="rounded-full bg-primary p-2 text-primary-foreground disabled:opacity-50">
            <Plus className="h-4 w-4" />
          </IconTip>
        </form>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </TooltipProvider>
      </DialogContent>
    </Dialog>
  )
}
