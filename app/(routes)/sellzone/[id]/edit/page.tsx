"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { api } from "@/lib/api"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type Contact = { label: string; url: string }
type ProductImage = { id: string; url: string }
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
  expires_at: string
  product_images?: ProductImage[]
}

export default function EditProductPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user, isLoading } = useUser()
  const [product, setProduct] = useState<Product | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [price, setPrice] = useState("")
  const [lat, setLat] = useState("")
  const [lng, setLng] = useState("")
  const [visibility, setVisibility] = useState("public")
  const [category, setCategory] = useState("other")
  const [startsAt, setStartsAt] = useState("")
  const [links, setLinks] = useState<Contact[]>([{ label: "WhatsApp", url: "" }])
  const [acceptsBids, setAcceptsBids] = useState(true)
  const [acceptsBuy, setAcceptsBuy] = useState(true)
  const [acceptsExchange, setAcceptsExchange] = useState(true)
  const [images, setImages] = useState<ProductImage[]>([])
  const [files, setFiles] = useState<FileList | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!params.id) return
    api(`/api/products/${params.id}`)
      .then((data: Product) => {
        setProduct(data)
        setTitle(data.title)
        setDescription(data.description)
        setPrice(data.price == null ? "" : String(data.price))
        setLat(String(data.lat))
        setLng(String(data.lng))
        setVisibility(data.visibility)
        setCategory((data as Product & { category?: string }).category || "other")
        setLinks(data.contact_links?.length ? data.contact_links : [{ label: "WhatsApp", url: "" }])
        setAcceptsBids(data.accepts_bids)
        setAcceptsBuy(data.accepts_buy)
        setAcceptsExchange(data.accepts_exchange)
        setImages(data.product_images || [])
      })
      .catch((err) => setError(err.message))
  }, [params.id])

  const updateLink = (index: number, field: keyof Contact, value: string) => {
    setLinks((current) => current.map((link, linkIndex) => linkIndex === index ? { ...link, [field]: value } : link))
  }

  const removeImage = async (imageId: string) => {
    if (!product) return
    setError("")
    try {
      await api(`/api/products/${product.id}/images?imageId=${imageId}`, { method: "DELETE" })
      setImages((current) => current.filter((image) => image.id !== imageId))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the image")
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!product) return
    setSaving(true)
    setError("")
    try {
      const saved = await api(`/api/products/${product.id}`, {
        method: "PATCH",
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
          contact_links: links,
        }),
      })
      if (new Date(saved.expires_at).getTime() !== new Date(product.expires_at).getTime()) {
        throw new Error("The weekly end date changed. Reload and try again.")
      }

      const room = 5 - images.length
      const selected = Array.from(files || []).slice(0, Math.max(room, 0))
      for (const file of selected) {
        const form = new FormData()
        form.set("file", file)
        await api(`/api/products/${product.id}/images`, { method: "POST", body: form })
      }
      router.push(`/sellzone/${product.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the ad")
    } finally {
      setSaving(false)
    }
  }

  if (!product && !error) return <div className="container py-8 text-sm text-muted-foreground">Loading ad...</div>
  if (!product) return <div className="container py-8 text-sm text-destructive">{error}</div>
  if (isLoading) return <div className="container py-8 text-sm text-muted-foreground">Loading ad...</div>
  if (!user) return <div className="container py-8 text-sm text-muted-foreground">Sign in to edit this ad.</div>
  if (user.id !== product.user_id) {
    return <div className="container py-8 text-sm text-muted-foreground">Only the seller can edit this ad.</div>
  }

  return (
    <div className="container max-w-xl py-8">
      <Card>
        <CardHeader>
          <CardTitle>Edit ad</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Ends {new Date(product.expires_at).toLocaleString()}. Saving keeps that date. It moves only when you pay to extend this same ad.
            </p>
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
            <div className="space-y-3">
              <Label>Contact links</Label>
              {links.map((link, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                  <Input aria-label="Contact label" value={link.label} onChange={(event) => updateLink(index, "label", event.target.value)} required />
                  <Input aria-label="Contact link" placeholder="https://, mailto:, or tel:" value={link.url} onChange={(event) => updateLink(index, "url", event.target.value)} required />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={links.length === 1}
                    onClick={() => setLinks((current) => current.filter((_, linkIndex) => linkIndex !== index))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={links.length >= 8}
                onClick={() => setLinks((current) => [...current, { label: "", url: "" }])}
              >
                Add contact
              </Button>
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsBids} onChange={(event) => setAcceptsBids(event.target.checked)} /> Bids</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsBuy} onChange={(event) => setAcceptsBuy(event.target.checked)} /> Buy</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={acceptsExchange} onChange={(event) => setAcceptsExchange(event.target.checked)} /> Exchange</label>
            </div>
            {images.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {images.map((image) => (
                  <div key={image.id} className="space-y-2">
                    <img src={image.url} alt="" className="h-28 w-full rounded-md object-cover" />
                    <Button type="button" variant="outline" size="sm" onClick={() => removeImage(image.id)}>Remove image</Button>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="images">Add images ({images.length} of 5)</Label>
              <Input id="images" type="file" accept="image/*" multiple disabled={images.length >= 5} onChange={(event) => setFiles(event.target.files)} />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</Button>
              <Button type="button" variant="outline" onClick={() => router.push(`/sellzone/${product.id}`)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
