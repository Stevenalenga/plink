"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function NewProductPage() {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [price, setPrice] = useState("")
  const [lat, setLat] = useState("")
  const [lng, setLng] = useState("")
  const [visibility, setVisibility] = useState("public")
  const [category, setCategory] = useState("other")
  const [startsAt, setStartsAt] = useState("")
  const [contactLabel, setContactLabel] = useState("WhatsApp")
  const [contactUrl, setContactUrl] = useState("")
  const [acceptsBids, setAcceptsBids] = useState(true)
  const [acceptsBuy, setAcceptsBuy] = useState(true)
  const [acceptsExchange, setAcceptsExchange] = useState(true)
  const [files, setFiles] = useState<FileList | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError("")
    try {
      const product = await api("/api/products", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          price: price === "" ? null : Number(price),
          lat: Number(lat),
          lng: Number(lng),
          visibility,
          category,
          starts_at: startsAt ? new Date(startsAt).toISOString() : undefined,
          accepts_bids: acceptsBids,
          accepts_buy: acceptsBuy,
          accepts_exchange: acceptsExchange,
          contact_links: [{ label: contactLabel, url: contactUrl }],
        }),
      })

      const selected = Array.from(files || []).slice(0, 5)
      for (const file of selected) {
        const form = new FormData()
        form.set("file", file)
        await api(`/api/products/${product.id}/images`, { method: "POST", body: form })
      }
      router.push(`/sellzone/${product.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the ad")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="container max-w-xl py-8">
      <Card>
        <CardHeader>
          <CardTitle>New Sellzone ad</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="starts">Show starting</Label>
              <Input id="starts" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <select id="category" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="food">Food</option>
                <option value="shop">Shop</option>
                <option value="service">Service</option>
                <option value="event">Event</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea id="description" className="min-h-28 w-full rounded-md border bg-background px-3 py-2 text-base md:text-sm" value={description} onChange={(event) => setDescription(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price">Price (optional)</Label>
              <Input id="price" type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="lat">Latitude</Label>
                <Input id="lat" type="number" step="any" value={lat} onChange={(event) => setLat(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lng">Longitude</Label>
                <Input id="lng" type="number" step="any" value={lng} onChange={(event) => setLng(event.target.value)} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="visibility">Who can view</Label>
              <select id="visibility" className="h-11 w-full rounded-md border bg-background px-3 text-base md:text-sm" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                <option value="public">Public</option>
                <option value="followers">Followers</option>
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contact-label">Contact label</Label>
                <Input id="contact-label" value={contactLabel} onChange={(event) => setContactLabel(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact-url">Contact link</Label>
                <Input id="contact-url" placeholder="https://, mailto:, or tel:" value={contactUrl} onChange={(event) => setContactUrl(event.target.value)} required />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsBids} onChange={(event) => setAcceptsBids(event.target.checked)} /> Bids</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsBuy} onChange={(event) => setAcceptsBuy(event.target.checked)} /> Buy</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsExchange} onChange={(event) => setAcceptsExchange(event.target.checked)} /> Exchange</label>
            </div>
            <div className="space-y-2">
              <Label htmlFor="images">Images (up to 5)</Label>
              <Input id="images" type="file" accept="image/*" multiple onChange={(event) => setFiles(event.target.files)} />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Publish for 7 days"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
