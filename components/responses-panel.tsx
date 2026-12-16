"use client"

import { FormEvent, useEffect, useState } from "react"
import { Flag, Star, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ReportDialog, type ReportTarget } from "@/components/safety-controls"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

type Author = { id: string; name: string | null }
type CommentRow = { id: string; body: string; created_at: string; author: Author }
type ReviewRow = { id: string; rating: number; body: string; created_at: string; author: Author }

function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  return (
    <span className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`${star} star${star === 1 ? "" : "s"}`}
          disabled={!onChange}
          onClick={() => onChange?.(star)}
          className="text-amber-500 disabled:cursor-default"
        >
          <Star className={`h-4 w-4 ${star <= value ? "fill-current" : ""}`} />
        </button>
      ))}
    </span>
  )
}

export function ResponsesPanel({
  targetType,
  targetId,
  ownerId,
  title,
}: {
  targetType: "location" | "product"
  targetId: string
  ownerId: string
  title: string
}) {
  const { user } = useUser()
  const [comments, setComments] = useState<CommentRow[]>([])
  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [average, setAverage] = useState(0)
  const [count, setCount] = useState(0)
  const [rating, setRating] = useState(0)
  const [reviewBody, setReviewBody] = useState("")
  const [comment, setComment] = useState("")
  const [error, setError] = useState("")
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)

  const load = () => {
    api(`/api/comments?targetType=${targetType}&targetId=${targetId}`)
      .then((data) => setComments(data.comments || []))
      .catch((err) => setError(err instanceof Error ? err.message : "Comments could not be loaded."))
    if (targetType !== "location") return
    api(`/api/locations/${targetId}/review`)
      .then((data) => {
        setReviews(data.reviews || [])
        setAverage(Number(data.average) || 0)
        setCount(Number(data.count) || 0)
        setRating(data.mine?.rating || 0)
        setReviewBody(data.mine?.body || "")
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Reviews could not be loaded."))
  }

  useEffect(() => {
    load()
  }, [targetType, targetId])

  const sendComment = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    try {
      await api("/api/comments", {
        method: "POST",
        body: JSON.stringify({ targetType, targetId, body: comment.trim() }),
      })
      setComment("")
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The comment could not be sent.")
    }
  }

  const saveReview = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    try {
      await api(`/api/locations/${targetId}/review`, {
        method: "PUT",
        body: JSON.stringify({ rating, body: reviewBody.trim() }),
      })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The review could not be saved.")
    }
  }

  const removeComment = async (id: string) => {
    setError("")
    try {
      await api(`/api/comments/${id}`, { method: "DELETE" })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The comment could not be removed.")
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="space-y-4">
        {targetType === "location" ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {count ? `${average.toFixed(1)} from ${count} review${count === 1 ? "" : "s"}` : "No reviews yet"}
            </p>
            {user ? (
              <form onSubmit={saveReview} className="space-y-2">
                <Stars value={rating} onChange={setRating} />
                <Textarea value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} maxLength={500} placeholder={`Review ${title}`} aria-label="Review" className="min-h-20" />
                <Button type="submit" size="sm" disabled={rating < 1}>Save review</Button>
              </form>
            ) : null}
            <ul className="space-y-2">
              {reviews.slice(0, 5).map((review) => (
                <li key={review.id} className="rounded-md border px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{review.author.name || "Member"}</span>
                    <span className="flex items-center gap-2">
                      <Stars value={review.rating} />
                      {user && user.id !== review.author.id ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" aria-label="Report review" className="text-muted-foreground" onClick={() => setReportTarget({ type: "review", id: review.id, title: "this review" })}>
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Report review</TooltipContent>
                        </Tooltip>
                      ) : null}
                    </span>
                  </div>
                  {review.body ? <p className="mt-1">{review.body}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <form onSubmit={sendComment} className="space-y-2">
          <Textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500} placeholder={`Comment on ${title}`} aria-label="Comment" className="min-h-20" disabled={!user} />
          <Button type="submit" size="sm" disabled={!user || comment.trim().length < 1}>Comment</Button>
        </form>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <ul className="space-y-2">
          {comments.slice(0, 8).map((item) => {
            const canRemove = user && (user.id === item.author.id || user.id === ownerId)
            return (
              <li key={item.id} className="rounded-md border px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{item.author.name || "Member"}</span>
                  <span className="flex items-center gap-2">
                    {canRemove ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label="Remove comment" className="text-muted-foreground" onClick={() => void removeComment(item.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Remove comment</TooltipContent>
                      </Tooltip>
                    ) : null}
                    {user && user.id !== item.author.id ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label="Report comment" className="text-muted-foreground" onClick={() => setReportTarget({ type: "comment", id: item.id, title: "this comment" })}>
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Report comment</TooltipContent>
                      </Tooltip>
                    ) : null}
                  </span>
                </div>
                <p className="mt-1">{item.body}</p>
              </li>
            )
          })}
        </ul>
        <ReportDialog target={reportTarget} onOpenChange={(open) => { if (!open) setReportTarget(null) }} />
      </div>
    </TooltipProvider>
  )
}
