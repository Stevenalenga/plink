"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { api } from "@/lib/api"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { ChatPerson, ChatWindow, personLabel } from "@/components/chat/chat-window"
import { useUser } from "@/hooks/use-user"

export function ChatSheet({
  person,
  onOpenChange,
}: {
  person: ChatPerson | null
  onOpenChange: (open: boolean) => void
}) {
  const { user } = useUser()
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [isOpening, setIsOpening] = useState(false)

  useEffect(() => {
    if (!person) {
      setConversationId(null)
      setError("")
      return
    }

    let cancelled = false
    setIsOpening(true)
    setError("")
    setConversationId(null)
    api("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ userId: person.id }),
    })
      .then((data) => {
        if (!cancelled) setConversationId(data.conversation.id)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "The conversation could not be opened.")
      })
      .finally(() => {
        if (!cancelled) setIsOpening(false)
      })

    return () => {
      cancelled = true
    }
  }, [person?.id])

  return (
    <Sheet open={Boolean(person)} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetTitle className="sr-only">{person ? `Message ${personLabel(person)}` : "Message"}</SheetTitle>
        {person && conversationId && user ? (
          <ChatWindow conversationId={conversationId} person={person} currentUserId={user.id} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            {error ? <p className="text-destructive">{error}</p> : null}
            {isOpening || (person && !error) ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
