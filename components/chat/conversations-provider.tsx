"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { useUser } from "@/hooks/use-user"
import { api } from "@/lib/api"
import type { ChatPerson } from "./chat-window"

type ConversationSummary = {
  id: string
  updated_at: string
  status?: "pending" | "accepted" | "declined"
  requested_by?: string | null
  unread: number
  last_message: { body: string; sender_id: string; created_at: string; kind?: string | null } | null
  person: ChatPerson
}

// The inbox and both navigation badges use the same snapshot and poll.
function useConversationList(active: boolean, inInbox: boolean) {
  const { user } = useUser()
  const userId = active ? user?.id : undefined
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [listError, setListError] = useState("")
  const [isListLoading, setIsListLoading] = useState(true)
  const [markingRead, setMarkingRead] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latest.current
    try {
      const data = await api("/api/conversations")
      if (request !== latest.current) return
      setConversations(data.conversations || [])
      setListError("")
    } catch (err) {
      if (request === latest.current) setListError(err instanceof Error ? err.message : "Conversations could not be loaded.")
    } finally {
      if (request === latest.current) setIsListLoading(false)
    }
  }, [])

  useEffect(() => {
    setConversations([])
    setListError("")
    setIsListLoading(true)
  }, [userId])

  useEffect(() => {
    if (!userId) return
    load()
    const interval = window.setInterval(load, inInbox ? 15000 : 30000)
    return () => {
      latest.current++
      window.clearInterval(interval)
    }
  }, [userId, inInbox, load])

  const markAllRead = async () => {
    if (markingRead) return
    setMarkingRead(true)
    try {
      await api("/api/conversations", { method: "PATCH" })
      // Invalidate older polls and reconcile any messages arriving during the update.
      setConversations((current) => current.map((item) => ({ ...item, unread: 0 })))
      await load()
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Could not mark messages as read.")
    } finally {
      setMarkingRead(false)
    }
  }

  const unreadMessages = conversations.reduce((total, item) => total + item.unread, 0)
  return { conversations, setConversations, unreadMessages, load, isListLoading, listError, setListError, markAllRead, markingRead }
}

const ConversationsContext = createContext<ReturnType<typeof useConversationList> | null>(null)

export function ConversationsProvider({ children, active, inInbox }: { children: ReactNode; active: boolean; inInbox: boolean }) {
  const value = useConversationList(active, inInbox)
  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>
}

export function useConversations() {
  const context = useContext(ConversationsContext)
  if (!context) throw new Error("Missing ConversationsProvider")
  return context
}
