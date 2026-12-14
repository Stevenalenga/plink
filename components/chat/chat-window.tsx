"use client"

import { FormEvent, useEffect, useRef, useState } from "react"
import { Loader2, Send } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export type ChatPerson = {
  id: string
  name: string | null
  avatar_url: string | null
}

export type ChatMessage = {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  created_at: string
  read_at: string | null
}

const POLL_MS = 4000

export function personLabel(person: ChatPerson) {
  const name = person.name?.trim()
  return name || "Member"
}

function sameUser(a: string | null | undefined, b: string) {
  return (a || "").toLowerCase() === b.toLowerCase()
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map<string, ChatMessage>()
  for (const message of current) byId.set(message.id, message)
  for (const message of incoming) byId.set(message.id, message)
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export function ChatWindow({
  conversationId,
  person,
  currentUserId,
  onBack,
}: {
  conversationId: string
  person: ChatPerson
  currentUserId: string
  onBack?: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState("")
  const [request, setRequest] = useState<{ status: "pending" | "accepted" | "declined"; requested_by: string | null }>({
    status: "accepted",
    requested_by: null,
  })
  const [isDeciding, setIsDeciding] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)

  const load = async (initial = false) => {
    try {
      const data = await api(`/api/conversations/${conversationId}/messages`)
      setMessages((current) => mergeMessages(initial ? [] : current, data.messages || []))
      if (data.conversation?.status) {
        setRequest({ status: data.conversation.status, requested_by: data.conversation.requested_by || null })
      }
      setError("")
    } catch (err) {
      if (initial) setError(err instanceof Error ? err.message : "Messages could not be loaded.")
    } finally {
      if (initial) setIsLoading(false)
    }
  }

  const decide = async (status: "accepted" | "declined") => {
    setIsDeciding(true)
    setError("")
    try {
      const data = await api(`/api/conversations/${conversationId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      })
      setRequest({
        status: data.conversation.status,
        requested_by: data.conversation.requested_by || null,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request could not be updated.")
    } finally {
      setIsDeciding(false)
    }
  }

  useEffect(() => {
    setIsLoading(true)
    setMessages([])
    stickToBottom.current = true
    load(true)
    const interval = window.setInterval(() => load(false), POLL_MS)
    return () => window.clearInterval(interval)
  }, [conversationId])

  useEffect(() => {
    const el = scroller.current
    if (!el || !stickToBottom.current) return
    el.scrollTop = el.scrollHeight
  }, [messages])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text || isSending) return
    setIsSending(true)
    setError("")
    try {
      const data = await api(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      })
      if (data.message) {
        stickToBottom.current = true
        setMessages((current) => mergeMessages(current, [data.message]))
      }
      setDraft("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The message could not be sent.")
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3 pr-12">
        {onBack ? (
          <Button type="button" variant="ghost" size="sm" className="md:hidden" onClick={onBack}>
            Back
          </Button>
        ) : null}
        <div className="min-w-0">
          <p className="truncate font-semibold">{personLabel(person)}</p>
          <p className="text-xs text-muted-foreground">
            {request.status === "pending" && sameUser(request.requested_by, currentUserId)
              ? "Waiting for them to accept"
              : request.status === "pending"
                ? "Message request"
                : request.status === "declined"
                  ? "Request declined"
                  : "Direct message"}
          </p>
        </div>
      </div>

      <div ref={scroller} onScroll={onScroll} className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : null}
        {!isLoading && messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p>
        ) : null}
        {messages.map((message) => {
          const mine = message.sender_id === currentUserId
          return (
            <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                  mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                )}
              >
                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                <p className={cn("mt-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                  {new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {error ? <p className="px-4 pb-2 text-sm text-destructive">{error}</p> : null}

      {request.status === "pending" && !sameUser(request.requested_by, currentUserId) ? (
        <div className="space-y-3 border-t p-3">
          <p className="text-sm text-muted-foreground">Accept this message to keep chatting. You do not follow each other.</p>
          <div className="flex gap-2">
            <Button type="button" onClick={() => decide("accepted")} disabled={isDeciding}>Accept</Button>
            <Button type="button" variant="outline" onClick={() => decide("declined")} disabled={isDeciding}>Decline</Button>
          </div>
        </div>
      ) : request.status === "declined" ? (
        <p className="border-t p-3 text-sm text-muted-foreground">This message request was declined.</p>
      ) : request.status === "pending" && messages.length > 0 ? (
        <p className="border-t p-3 text-sm text-muted-foreground">Waiting for {personLabel(person)} to accept your message.</p>
      ) : (
        <form onSubmit={send} className="flex gap-2 border-t p-3">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={request.status === "pending" ? "Send a message request" : `Message ${personLabel(person)}`}
            aria-label="Message"
            maxLength={1000}
            disabled={isSending || isLoading}
          />
          <Button type="submit" disabled={isSending || isLoading || !draft.trim()} aria-label="Send">
            {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      )}
    </div>
  )
}
