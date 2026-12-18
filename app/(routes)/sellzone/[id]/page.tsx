"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { api } from "@/lib/api"
import { useUser } from "@/hooks/use-user"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { ShareButton } from "@/components/share-button"
import { Flag } from "lucide-react"
import { ReportDialog, type ReportTarget } from "@/components/safety-controls"
import { ResponsesPanel } from "@/components/responses-panel"
import { OwnerStats, startBoost } from "@/components/owner-stats"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type Contact = { label: string; url: string }
type Bid = { id: string; bidder_id: string; amount: number; message: string | null; status: string }
type Offer = { id: string; sender_id: string; type: string; amount: number | null; offered_item: string | null; message: string | null; status: string }
type Arrangement = { id: string; seller_id: string; counterparty_id: string; meetup_mode: string; note: string | null; lat: number | null; lng: number | null }
type Message = { id: string; sender_id: string; body: string; created_at: string }

function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const remaining = new Date(expiresAt).getTime() - now
  if (remaining <= 0) return null

  const totalSeconds = Math.floor(remaining / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const parts = [
    ...(days > 0 ? [`${days}d`] : []),
    `${hours}h`,
    `${String(minutes).padStart(2, "0")}m`,
    `${String(seconds).padStart(2, "0")}s`,
  ]
  const urgent = remaining <= 24 * 60 * 60 * 1000

  return (
    <p className={urgent ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
      Expires in {parts.join(" ")}
    </p>
  )
}

type Product = {
  id: string
  user_id: string
  title: string
  description: string
  price: number | null
  currency: string
  lat: number
  lng: number
  visibility: string
  accepts_bids: boolean
  accepts_buy: boolean
  accepts_exchange: boolean
  contact_links: Contact[]
  status: string
  expires_at: string
  active: boolean
  product_images?: Array<{ id: string; url: string }>
  bids: Bid[]
  offers: Offer[]
  arrangements: Arrangement[]
}

export default function ProductPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user, isLoading } = useUser()
  const { toast } = useToast()
  const [product, setProduct] = useState<Product | null>(null)
  const [error, setError] = useState("")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [offeredItem, setOfferedItem] = useState("")
  const [thread, setThread] = useState<{ arrangement: Arrangement; messages: Message[] } | null>(null)
  const [message, setMessage] = useState("")
  const [meetupNote, setMeetupNote] = useState("")
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)

  const load = () => {
    api(`/api/products/${params.id}`)
      .then((data) => {
        setProduct(data)
        const mine = (data.arrangements as Arrangement[]).find((item) =>
          item.seller_id === user?.id || item.counterparty_id === user?.id
        )
        if (mine) {
          api(`/api/arrangements/${mine.id}`).then((full) => setThread({ arrangement: full, messages: full.messages || [] })).catch(() => null)
        }
      })
      .catch((err) => setError(err.message))
  }

  useEffect(() => {
    if (params.id) load()
  }, [params.id, user?.id])

  useEffect(() => {
    if (!params.id) return
    api("/api/views", { method: "POST", body: JSON.stringify({ targetType: "product", targetId: params.id }) }).catch(() => null)
  }, [params.id])

  if (!product && !error) return <div className="container py-8 text-sm text-muted-foreground">Loading ad...</div>
  if (!product) return <div className="container py-8 text-sm text-destructive">{error}</div>

  const isOwner = user?.id === product.user_id

  const report = (err: unknown, fallback: string) => {
    const message = err instanceof Error && err.message ? err.message : fallback
    setError(message)
    toast({ title: "Not saved", description: message, variant: "destructive" })
  }

  const sendBid = async () => {
    if (!user) {
      report(new Error("Sign in to respond to this ad."), "Sign in to respond to this ad.")
      return
    }
    setError("")
    try {
      await api(`/api/products/${product.id}/bids`, { method: "POST", body: JSON.stringify({ amount: Number(amount), message: note }) })
      setAmount("")
      setNote("")
      toast({ title: "Bid saved", description: "The seller can see your bid." })
      load()
    } catch (err) {
      report(err, "The bid could not be saved.")
    }
  }

  const sendOffer = async (type: "buy" | "exchange") => {
    if (!user) {
      report(new Error("Sign in to respond to this ad."), "Sign in to respond to this ad.")
      return
    }
    setError("")
    try {
      await api(`/api/products/${product.id}/offers`, {
        method: "POST",
        body: JSON.stringify({ type, amount: type === "buy" ? Number(amount) : undefined, offered_item: offeredItem, message: note }),
      })
      toast({
        title: type === "buy" ? "Buy request saved" : "Exchange request saved",
        description: "The seller can see your request.",
      })
      load()
    } catch (err) {
      report(err, "The request could not be saved.")
    }
  }

  const decide = async (kind: "bids" | "offers", id: string, status: "accepted" | "rejected") => {
    setError("")
    try {
      await api(`/api/products/${product.id}/${kind}/${id}`, { method: "PATCH", body: JSON.stringify({ status }) })
      toast({
        title: status === "accepted" ? "Response accepted" : "Response declined",
        description: status === "accepted" ? "A private meetup is now open." : "The other person can see your decision.",
      })
      load()
    } catch (err) {
      report(err, "The response could not be updated.")
    }
  }

  const sendMessage = async () => {
    if (!thread) return
    setError("")
    try {
      await api(`/api/arrangements/${thread.arrangement.id}/messages`, { method: "POST", body: JSON.stringify({ body: message }) })
      setMessage("")
      toast({ title: "Message sent" })
      load()
    } catch (err) {
      report(err, "The message could not be sent.")
    }
  }

  const removeAd = async () => {
    if (!product) return
    if (!window.confirm("Remove this ad? Bids and requests on it will be removed too.")) return
    setError("")
    try {
      await api(`/api/products/${product.id}`, { method: "DELETE" })
      router.push("/sellzone/mine")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the ad")
    }
  }

  const saveMeetup = async (mode: "pinned" | "other") => {
    if (!thread) return
    setError("")
    try {
      await api(`/api/arrangements/${thread.arrangement.id}`, {
        method: "PATCH",
        body: JSON.stringify({ meetup_mode: mode, note: meetupNote }),
      })
      toast({
        title: "Meeting place saved",
        description: mode === "pinned" ? "You will meet at the pin." : "The other meeting place was saved.",
      })
      load()
    } catch (err) {
      report(err, "The meeting place could not be saved.")
    }
  }

  return (
    <div className="container max-w-3xl space-y-6 py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">{product.title}</h1>
        <div className="flex flex-wrap justify-end gap-2">
          <ShareButton title={product.title} text={product.description} url={`/sellzone/${product.id}`} />
          {user && !isOwner ? (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Report this ad"
                    onClick={() => setReportTarget({ type: "product", id: product.id, title: product.title })}
                  >
                    <Flag className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Report this ad</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
          {user && !isOwner ? (
            <Button variant="outline" onClick={() => {
              api("/api/contacts", { method: "POST", body: JSON.stringify({ targetType: "product", targetId: product.id }) }).catch(() => null)
              router.push(`/messages?with=${product.user_id}`)
            }}>Message</Button>
          ) : null}
          {isOwner ? <Button variant="outline" asChild><Link href={`/sellzone/${product.id}/edit`}>Edit</Link></Button> : null}
          {isOwner ? <Button variant="outline" onClick={() => startBoost("product", product.id, "week").catch((err) => setError(err instanceof Error ? err.message : "Boost could not start."))}>Boost</Button> : null}
          {isOwner ? <Button variant="outline" onClick={removeAd}>Remove</Button> : null}
          <Button variant="outline" asChild><Link href="/sellzone">All ads</Link></Button>
        </div>
      </div>
      <ReportDialog target={reportTarget} onOpenChange={(open) => { if (!open) setReportTarget(null) }} />
      {isOwner ? <OwnerStats targetType="product" targetId={product.id} /> : null}
      <p className="text-sm text-muted-foreground">
        Ends {new Date(product.expires_at).toLocaleString()}. Editing this ad keeps that date. It moves only when you pay to extend it.
      </p>
      {product.active ? <ExpiryCountdown expiresAt={product.expires_at} /> : null}
      {!product.active ? <p className="text-sm text-muted-foreground">This ad has expired. Existing bids and requests are still here.</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {(product.product_images || []).map((image) => (
          <img key={image.id} src={image.url} alt="" className="h-40 w-full rounded-md object-cover" />
        ))}
      </div>
      <p>{product.description}</p>
      <ResponsesPanel targetType="product" targetId={product.id} ownerId={product.user_id} title={product.title} />
      <p className="text-sm text-muted-foreground">
        {product.price != null ? `${product.currency} ${product.price}` : "No listed price"} · {product.visibility} · pin {product.lat.toFixed(5)}, {product.lng.toFixed(5)}
      </p>
      <div className="flex flex-wrap gap-3">
        {product.contact_links.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="text-sm underline">{link.label}</a>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!isOwner && product.active ? (
        <Card>
          <CardHeader><CardTitle>Respond</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? <p className="text-sm text-muted-foreground">Checking your session...</p> : null}
            {!isLoading && !user ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Sign in to bid, plan a buy, or plan an exchange. Your response is saved to this ad.</p>
                <Button asChild><Link href="/login">Sign in</Link></Button>
              </div>
            ) : null}
            {!isLoading && user ? (
              <>
                <Input placeholder="Amount" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} />
                <Input placeholder="Note" value={note} onChange={(event) => setNote(event.target.value)} />
                <Input placeholder="Item you would exchange" value={offeredItem} onChange={(event) => setOfferedItem(event.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {product.accepts_bids ? <Button onClick={sendBid}>Place bid</Button> : null}
                  {product.accepts_buy ? <Button variant="outline" onClick={() => sendOffer("buy")}>Plan a buy</Button> : null}
                  {product.accepts_exchange ? <Button variant="outline" onClick={() => sendOffer("exchange")}>Plan an exchange</Button> : null}
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {isOwner ? (
        <Card>
          <CardHeader><CardTitle>Bids and requests</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {product.bids.map((bid) => (
              <div key={bid.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Bid {bid.amount} · {bid.status} {bid.message ? `· ${bid.message}` : ""}</span>
                {bid.status === "pending" ? (
                  <span className="space-x-2">
                    <Button size="sm" onClick={() => decide("bids", bid.id, "accepted")}>Accept</Button>
                    <Button size="sm" variant="outline" onClick={() => decide("bids", bid.id, "rejected")}>Reject</Button>
                  </span>
                ) : null}
              </div>
            ))}
            {product.offers.map((offer) => (
              <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{offer.type} {offer.amount ?? ""} {offer.offered_item || ""} · {offer.status}</span>
                {offer.status === "pending" ? (
                  <span className="space-x-2">
                    <Button size="sm" onClick={() => decide("offers", offer.id, "accepted")}>Accept</Button>
                    <Button size="sm" variant="outline" onClick={() => decide("offers", offer.id, "rejected")}>Reject</Button>
                  </span>
                ) : null}
              </div>
            ))}
            {product.bids.length === 0 && product.offers.length === 0 ? <p className="text-sm text-muted-foreground">No responses yet.</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {thread ? (
        <Card>
          <CardHeader><CardTitle>Private meetup</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {thread.arrangement.meetup_mode === "pinned"
                ? `Meet at the pin (${product.lat.toFixed(5)}, ${product.lng.toFixed(5)}).`
                : thread.arrangement.note || "A different meeting place was proposed."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => saveMeetup("pinned")}>Use the pin</Button>
              <Button size="sm" variant="outline" onClick={() => saveMeetup("other")}>Use another place</Button>
            </div>
            <Input placeholder="Private note or other meeting place" value={meetupNote} onChange={(event) => setMeetupNote(event.target.value)} />
            <div className="space-y-2">
              {thread.messages.map((item) => (
                <p key={item.id} className="text-sm">{item.body}</p>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Message" />
              <Button onClick={sendMessage}>Send</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
