"use client"

import { FormEvent, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Check, CheckCheck, CornerUpLeft, Film, Flag, ImageIcon, Loader2, Paperclip, Send, Smile, UserRound, X } from "lucide-react"
import { api } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { PersonControls, ReportDialog } from "@/components/safety-controls"

const EMOJIS = ["😀", "😁", "😂", "🤣", "😊", "😍", "😘", "😎", "🤔", "😢", "😭", "😡", "👍", "👎", "🙏", "👏", "🔥", "❤️", "✨", "🎉", "💯", "📍", "📷", "🎁"]

export type ChatPerson = {
  id: string
  name: string | null
  avatar_url: string | null
}

export type ChatAttachment = {
  url?: string
  name?: string
  mime?: string
  userId?: string
}

export type ChatReply = {
  id: string
  senderId: string
  body: string
  kind?: string | null
}

export type ChatMessage = {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  kind?: "text" | "image" | "file" | "gif" | "contact" | null
  attachment?: ChatAttachment | null
  reply?: ChatReply | null
  created_at: string
  delivered_at?: string | null
  read_at: string | null
}

export function messagePreview(message: { body?: string | null; kind?: string | null } | null) {
  if (!message) return "No messages yet"
  if (message.kind === "image") return message.body?.trim() || "Photo"
  if (message.kind === "gif") return message.body?.trim() || "GIF"
  if (message.kind === "file") return message.body?.trim() || "File"
  if (message.kind === "contact") return `Contact: ${message.body || "Member"}`
  return message.body || "No messages yet"
}

const POLL_MS = 4000

export function personLabel(person: ChatPerson) {
  const name = person.name?.trim()
  return name || "Member"
}

function sameUser(a: string | null | undefined, b: string) {
  return (a || "").toLowerCase() === b.toLowerCase()
}

function replyAuthor(reply: ChatReply, currentUserId: string, person: ChatPerson) {
  return sameUser(reply.senderId, currentUserId) ? "You" : personLabel(person)
}

function QuotedMessage({
  reply,
  author,
  mine,
  onJump,
}: {
  reply: ChatReply
  author: string
  mine: boolean
  onJump: (id: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onJump(reply.id)}
      className={cn(
        "mb-1 block w-full rounded-md border-l-2 px-2 py-1 text-left text-xs",
        mine ? "border-primary-foreground/80 bg-primary-foreground/10" : "border-primary bg-background/70"
      )}
    >
      <span className="block font-medium">{author}</span>
      <span className="line-clamp-2 opacity-80">{messagePreview(reply)}</span>
    </button>
  )
}

function MessageBody({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const kind = message.kind || "text"
  const attachment = message.attachment
  if ((kind === "image" || kind === "gif") && attachment?.url) {
    return (
      <div className="space-y-1">
        <a href={attachment.url} target="_blank" rel="noreferrer">
          <img src={attachment.url} alt={attachment.name || (kind === "gif" ? "GIF" : "Photo")} className="max-h-52 rounded-lg" />
        </a>
        {message.body ? <p className="whitespace-pre-wrap break-words">{message.body}</p> : null}
      </div>
    )
  }
  if (kind === "file" && attachment?.url) {
    return (
      <a href={attachment.url} target="_blank" rel="noreferrer" className="underline break-all">
        {attachment.name || message.body || "File"}
      </a>
    )
  }
  if (kind === "contact" && attachment?.userId) {
    return (
      <Link
        href={`/users/${attachment.userId}`}
        className={cn("block rounded-lg border px-2 py-1", mine ? "border-primary-foreground/30" : "border-border")}
      >
        <span className="block text-xs opacity-70">Contact</span>
        <span className="font-medium">{attachment.name || message.body || "Member"}</span>
      </Link>
    )
  }
  return <p className="whitespace-pre-wrap break-words">{message.body}</p>
}

function ReceiptMark({ message }: { message: ChatMessage }) {
  const label = message.read_at ? "Read" : message.delivered_at ? "Delivered" : "Sent"
  const Icon = message.delivered_at || message.read_at ? CheckCheck : Check
  return (
    <span className="inline-flex items-center" aria-label={label} title={label}>
      <Icon className={cn("h-3.5 w-3.5", message.read_at ? "text-sky-300" : "opacity-70")} />
    </span>
  )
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
  const [showReceipts, setShowReceipts] = useState(true)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [reportMessage, setReportMessage] = useState<ChatMessage | null>(null)
  const [panel, setPanel] = useState<"emoji" | "contact" | null>(null)
  const [contactQuery, setContactQuery] = useState("")
  const [contacts, setContacts] = useState<ChatPerson[]>([])
  const imageInput = useRef<HTMLInputElement>(null)
  const gifInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)

  const load = async (initial = false) => {
    try {
      const data = await api(`/api/conversations/${conversationId}/messages`)
      setMessages((current) => mergeMessages(initial ? [] : current, data.messages || []))
      if (data.conversation?.status) {
        setRequest({ status: data.conversation.status, requested_by: data.conversation.requested_by || null })
      }
      setShowReceipts(data.showReceipts !== false)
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
    setReplyTo(null)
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
        body: JSON.stringify({ body: text, replyTo: replyTo?.id || null }),
      })
      if (data.message) {
        stickToBottom.current = true
        setMessages((current) => mergeMessages(current, [data.message]))
      }
      setDraft("")
      setReplyTo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The message could not be sent.")
    } finally {
      setIsSending(false)
    }
  }

  const sendFile = async (file: File) => {
    const isImage = file.type.startsWith("image/")
    const limit = isImage ? 5 * 1024 * 1024 : 10 * 1024 * 1024
    if (file.size > limit) {
      setError(isImage ? "Images must be 5MB or smaller." : "Files must be 10MB or smaller.")
      return
    }
    setIsSending(true)
    setError("")
    try {
      const form = new FormData()
      form.set("file", file)
      if (draft.trim()) form.set("body", draft.trim())
      if (replyTo) form.set("replyTo", replyTo.id)
      const data = await api(`/api/conversations/${conversationId}/messages`, { method: "POST", body: form })
      if (data.message) {
        stickToBottom.current = true
        setMessages((current) => mergeMessages(current, [data.message]))
      }
      setDraft("")
      setReplyTo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The file could not be sent.")
    } finally {
      setIsSending(false)
    }
  }

  const sendContact = async (contact: ChatPerson) => {
    setIsSending(true)
    setError("")
    try {
      const data = await api(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ kind: "contact", attachment: { userId: contact.id, name: personLabel(contact) }, body: personLabel(contact), replyTo: replyTo?.id || null }),
      })
      if (data.message) {
        stickToBottom.current = true
        setMessages((current) => mergeMessages(current, [data.message]))
      }
      setContactQuery("")
      setContacts([])
      setReplyTo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The contact could not be sent.")
    } finally {
      setIsSending(false)
    }
  }

  const searchContacts = async () => {
    const term = contactQuery.trim()
    if (!term) return
    const { data, error: searchError } = await supabase.from("users").select("id, name, avatar_url").ilike("name", `%${term}%`).limit(8)
    if (searchError) {
      setError(searchError.message)
      return
    }
    setContacts((data || []).filter((item) => item.id !== currentUserId))
  }

  const jumpTo = (id: string) => {
    const node = document.getElementById(`message-${id}`)
    if (!node) return
    node.scrollIntoView({ behavior: "smooth", block: "center" })
    setHighlightedId(id)
    window.setTimeout(() => setHighlightedId((current) => (current === id ? null : current)), 1200)
  }

  const canCompose = request.status === "accepted" || (request.status === "pending" && sameUser(request.requested_by, currentUserId) && messages.length === 0)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3 pr-12">
        {onBack ? (
          <Button type="button" variant="ghost" size="sm" className="md:hidden" onClick={onBack}>
            Back
          </Button>
        ) : null}
        <div className="min-w-0 flex-1">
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
        <PersonControls userId={person.id} name={personLabel(person)} />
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
            <div key={message.id} id={`message-${message.id}`} className={cn("flex items-end gap-1", mine ? "justify-end" : "justify-start", highlightedId === message.id && "rounded-2xl ring-2 ring-primary")}>
              {mine && canCompose ? (
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Reply" onClick={() => setReplyTo(message)}>
                  <CornerUpLeft className="h-3.5 w-3.5" />
                </Button>
              ) : null}
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                  mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                )}
              >
                {message.reply ? (
                  <QuotedMessage
                    reply={message.reply}
                    author={replyAuthor(message.reply, currentUserId, person)}
                    mine={mine}
                    onJump={jumpTo}
                  />
                ) : null}
                <MessageBody message={message} mine={mine} />
                <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                  {new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  {mine && showReceipts ? <ReceiptMark message={message} /> : null}
                </p>
              </div>
              {!mine ? (
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Report message" title="Report message" onClick={() => setReportMessage(message)}>
                  <Flag className="h-3.5 w-3.5" />
                </Button>
              ) : null}
              {!mine && canCompose ? (
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Reply" onClick={() => setReplyTo(message)}>
                  <CornerUpLeft className="h-3.5 w-3.5" />
                </Button>
              ) : null}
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
        <form onSubmit={send} className="space-y-2 border-t p-3">
          {replyTo ? (
            <div className="flex items-start gap-2 rounded-md border-l-2 border-primary bg-muted px-2 py-1">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium">{sameUser(replyTo.sender_id, currentUserId) ? "You" : personLabel(person)}</p>
                <p className="truncate text-xs text-muted-foreground">{messagePreview(replyTo)}</p>
              </div>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : null}
          {panel === "emoji" ? (
            <div className="grid grid-cols-8 gap-1">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="rounded p-1 text-xl hover:bg-muted"
                  onClick={() => setDraft((current) => `${current}${emoji}`.slice(0, 1000))}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
          {panel === "contact" ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  value={contactQuery}
                  onChange={(event) => setContactQuery(event.target.value)}
                  placeholder="Search people by name"
                  aria-label="Search people"
                  disabled={isSending}
                />
                <Button type="button" variant="outline" onClick={() => void searchContacts()} disabled={isSending}>
                  Search
                </Button>
              </div>
              {contacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted"
                  onClick={() => void sendContact(contact)}
                >
                  {personLabel(contact)}
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label="Emoji" onClick={() => setPanel((current) => current === "emoji" ? null : "emoji")}>
              <Smile className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="GIF" onClick={() => gifInput.current?.click()} disabled={isSending}>
              <Film className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Photo" onClick={() => imageInput.current?.click()} disabled={isSending}>
              <ImageIcon className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="File" onClick={() => fileInput.current?.click()} disabled={isSending}>
              <Paperclip className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Contact" onClick={() => setPanel((current) => current === "contact" ? null : "contact")}>
              <UserRound className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex gap-2">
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
          </div>
          <input
            ref={imageInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void sendFile(file)
            }}
          />
          <input
            ref={gifInput}
            type="file"
            accept="image/gif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void sendFile(file)
            }}
          />
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,text/plain,application/zip,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void sendFile(file)
            }}
          />
        </form>
      )}
      <ReportDialog
        target={reportMessage ? { type: "message", id: reportMessage.id, title: "this message" } : null}
        onOpenChange={(open) => { if (!open) setReportMessage(null) }}
      />
    </div>
  )
}
