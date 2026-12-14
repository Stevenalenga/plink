"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Loader2, MessageCircle, Search } from "lucide-react"
import { api } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ChatPerson, ChatWindow, messagePreview, personLabel } from "@/components/chat/chat-window"
import { cn } from "@/lib/utils"

type ConversationSummary = {
  id: string
  updated_at: string
  status?: "pending" | "accepted" | "declined"
  requested_by?: string | null
  unread: number
  last_message: { body: string; sender_id: string; created_at: string; kind?: string | null } | null
  person: ChatPerson
}

export function MessagesInbox() {
  const { user, isAuthenticated, isLoading } = useUser()
  const router = useRouter()
  const searchParams = useSearchParams()
  const withId = searchParams.get("with")
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [listError, setListError] = useState("")
  const [isListLoading, setIsListLoading] = useState(true)
  const [composing, setComposing] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [searchResults, setSearchResults] = useState<ChatPerson[]>([])
  const [isSearching, setIsSearching] = useState(false)

  const load = async () => {
    try {
      const data = await api("/api/conversations")
      setConversations(data.conversations || [])
      setListError("")
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Conversations could not be loaded.")
    } finally {
      setIsListLoading(false)
    }
  }

  useEffect(() => {
    if (isLoading) return
    if (!isAuthenticated) {
      router.replace("/login")
      return
    }
    load()
    const interval = window.setInterval(load, 15000)
    return () => window.clearInterval(interval)
  }, [isAuthenticated, isLoading])

  useEffect(() => {
    if (!withId || !user || withId === user.id) return
    let cancelled = false
    api("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ userId: withId }),
    })
      .then((data) => {
        if (cancelled) return
        const opened = {
          id: data.conversation.id,
          updated_at: data.conversation.updated_at,
          status: data.conversation.status,
          requested_by: data.conversation.requested_by,
          unread: 0,
          last_message: null,
          person: data.person,
        }
        setConversations((current) => current.some((item) => item.id === opened.id) ? current : [opened, ...current])
        setSelectedId(opened.id)
        router.replace("/messages")
        load()
      })
      .catch((err) => {
        if (!cancelled) setListError(err instanceof Error ? err.message : "That conversation could not be opened.")
      })
    return () => {
      cancelled = true
    }
  }, [withId, user?.id])

  const selected = conversations.find((item) => item.id === selectedId) || null

  const searchPeople = async () => {
    const term = searchTerm.trim()
    if (!term) return
    setIsSearching(true)
    try {
      const { data, error } = await supabase
        .from("users")
        .select("id, name, avatar_url")
        .ilike("name", `%${term}%`)
        .limit(10)
      if (error) throw error
      setSearchResults((data || []).filter((person) => person.id !== user?.id))
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Search failed.")
    } finally {
      setIsSearching(false)
    }
  }

  const openPerson = async (person: ChatPerson) => {
    try {
      const data = await api("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ userId: person.id }),
      })
      const opened = {
        id: data.conversation.id,
        updated_at: data.conversation.updated_at,
        status: data.conversation.status,
        requested_by: data.conversation.requested_by,
        unread: 0,
        last_message: null,
        person: data.person || person,
      }
      setComposing(false)
      setSearchTerm("")
      setSearchResults([])
      setConversations((current) => current.some((item) => item.id === opened.id) ? current : [opened, ...current])
      setSelectedId(opened.id)
      await load()
    } catch (err) {
      setListError(err instanceof Error ? err.message : "The conversation could not be opened.")
    }
  }

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] min-h-0">
      <aside className={cn("flex w-full min-h-0 flex-col border-r md:w-80", selected && "hidden md:flex")}>
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h1 className="text-lg font-semibold">Messages</h1>
          <Button type="button" size="sm" variant="outline" onClick={() => setComposing((value) => !value)}>
            New message
          </Button>
        </div>
        {composing ? (
          <div className="space-y-2 border-b p-3">
            <div className="flex gap-2">
              <Input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") searchPeople()
                }}
                placeholder="Search people by name"
                aria-label="Search people by name"
              />
              <Button type="button" size="icon" variant="outline" onClick={searchPeople} disabled={isSearching} aria-label="Search">
                {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </Button>
            </div>
            {searchResults.map((person) => (
              <button
                key={person.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                onClick={() => openPerson(person)}
              >
                <span className="font-medium">{personLabel(person)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isListLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : null}
          {listError ? <p className="px-4 py-3 text-sm text-destructive">{listError}</p> : null}
          {!isListLoading && conversations.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              <MessageCircle className="mx-auto mb-2 h-5 w-5" />
              No conversations yet. Start one from the map, a bid, or New message.
            </div>
          ) : null}
          {conversations.map((conversation) => (
            <button
              key={conversation.id}
              type="button"
              onClick={() => setSelectedId(conversation.id)}
              className={cn(
                "flex w-full flex-col gap-1 border-b px-4 py-3 text-left hover:bg-muted/60",
                selectedId === conversation.id && "bg-muted"
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{personLabel(conversation.person)}</span>
                {conversation.unread > 0 ? (
                  <span className="rounded-full bg-destructive px-1.5 text-[10px] text-destructive-foreground">
                    {conversation.unread}
                  </span>
                ) : null}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {conversation.status === "pending" && conversation.requested_by?.toLowerCase() === user.id.toLowerCase()
                  ? "Waiting for them to accept"
                  : conversation.status === "pending"
                    ? "Message request"
                    : conversation.status === "declined"
                      ? "Message request declined"
                      : messagePreview(conversation.last_message)}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className={cn("flex h-full min-h-0 min-w-0 flex-1 flex-col", selected ? "flex" : "hidden md:flex")}>
        {selected ? (
          <div className="flex h-full min-h-0 w-full flex-col">
            <ChatWindow
              conversationId={selected.id}
              person={selected.person}
              currentUserId={user.id}
              onBack={() => setSelectedId(null)}
            />
          </div>
        ) : (
          <div className="hidden flex-1 items-center justify-center text-sm text-muted-foreground md:flex">
            Choose a conversation
          </div>
        )}
      </section>
    </div>
  )
}
