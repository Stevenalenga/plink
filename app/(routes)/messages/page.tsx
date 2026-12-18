import { Suspense } from "react"
import { Loader2 } from "lucide-react"
import { MessagesInbox } from "@/components/chat/messages-inbox"

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <MessagesInbox />
    </Suspense>
  )
}
