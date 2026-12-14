"use client"

import { Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { sharePage } from "@/lib/share"

export function ShareButton({
  title,
  text,
  url,
  label = "Share",
  variant = "outline",
  size = "sm",
  className,
}: {
  title: string
  text?: string
  url: string
  label?: string
  variant?: "outline" | "ghost" | "default"
  size?: "sm" | "default" | "icon"
  className?: string
}) {
  const { toast } = useToast()
  const iconOnly = label === "icon"

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      aria-label="Share"
      onClick={async (event) => {
        event.preventDefault()
        event.stopPropagation()
        try {
          const result = await sharePage({ title, text, url })
          if (result === "copied") {
            toast({ title: "Link copied", description: "Paste it into another app." })
          }
        } catch {
          toast({ title: "Could not share", description: "Try again.", variant: "destructive" })
        }
      }}
    >
      <Share2 className="h-4 w-4" />
      {iconOnly ? null : label}
    </Button>
  )
}
