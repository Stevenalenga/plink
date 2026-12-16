"use client"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Check, Pencil } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FollowerSelector } from "@/components/FollowerSelector"
import { api } from "@/lib/api"
import { isAuthError } from "@/lib/error-manager"

function CoordinateFields({
  lat,
  lng,
  setLat,
  setLng,
  editing,
  onToggle,
}: {
  lat?: number | null
  lng?: number | null
  setLat?: (v: number | null) => void
  setLng?: (v: number | null) => void
  editing: boolean
  onToggle: () => void
}) {
  const format = (value?: number | null) => (typeof value === "number" ? value.toFixed(5) : "—")
  const change = (raw: string, setValue?: (v: number | null) => void) => {
    const trimmed = raw.trim()
    const num = trimmed === "" ? null : Number(trimmed)
    setValue?.(num !== null && Number.isFinite(num) ? num : null)
  }

  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="latitude">Latitude</Label>
                <Input
                  id="latitude"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={lat ?? ""}
                  onChange={(event) => change(event.target.value, setLat)}
                  className="bg-background text-foreground border-border"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="longitude">Longitude</Label>
                <Input
                  id="longitude"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={lng ?? ""}
                  onChange={(event) => change(event.target.value, setLng)}
                  className="bg-background text-foreground border-border"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1 text-sm">
              <p><span className="text-muted-foreground">Latitude </span>{format(lat)}</p>
              <p><span className="text-muted-foreground">Longitude </span>{format(lng)}</p>
            </div>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={editing ? "Done editing coordinates" : "Edit coordinates"}
          onClick={onToggle}
        >
          {editing ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  )
}

export function LocationDialog({
  open,
  locationName,
  locationUrl,
  visibility,
  setLocationName,
  setLocationUrl,
  setVisibility,
  onCancel,
  onSave,
  onProductPublished,
  lat,
  lng,
  setLat,
  setLng,
}: {
  open: boolean
  locationName: string
  locationUrl?: string
  visibility: "public" | "followers" | "private"
  setLocationName: (v: string) => void
  setLocationUrl?: (v: string) => void
  setVisibility: (v: "public" | "followers" | "private") => void
  onCancel: () => void
  onSave: (validatedUrl: string | null, expiresAt?: string | null, selectedFollowers?: string[], acceptsBids?: boolean, category?: string, startsAt?: string) => void
  onProductPublished?: (product: { id: string; title: string; lat: number; lng: number; expires_at: string }) => void
  lat?: number | null
  lng?: number | null
  setLat?: (v: number | null) => void
  setLng?: (v: number | null) => void
}) {
  const [url, setUrl] = useState(locationUrl || "")
  const [expirationOption, setExpirationOption] = useState<'24h' | 'never' | 'custom'>('24h')
  const [customHours, setCustomHours] = useState<number>(24)
  const [useSelectiveSharing, setUseSelectiveSharing] = useState(false)
  const [selectedFollowers, setSelectedFollowers] = useState<string[]>([])
  const [acceptsBids, setAcceptsBids] = useState(false)
  const [category, setCategory] = useState("other")
  const [startsAt, setStartsAt] = useState("")
  const [productCategory, setProductCategory] = useState("other")
  const [tab, setTab] = useState("location")
  const [productTitle, setProductTitle] = useState("")
  const [productDescription, setProductDescription] = useState("")
  const [productPrice, setProductPrice] = useState("")
  const [productVisibility, setProductVisibility] = useState<"public" | "followers">("public")
  const [contactLabel, setContactLabel] = useState("WhatsApp")
  const [contactUrl, setContactUrl] = useState("")
  const [acceptsBuy, setAcceptsBuy] = useState(true)
  const [acceptsExchange, setAcceptsExchange] = useState(true)
  const [productFiles, setProductFiles] = useState<FileList | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [editingCoordinates, setEditingCoordinates] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const handleSave = () => {
    if (!locationName.trim()) {
      toast({
        title: "Location name is required",
        variant: "destructive",
      })
      return
    }

    // Validate URL if provided
    let validatedUrl = url.trim()
    if (validatedUrl) {
      try {
        if (!validatedUrl.startsWith('http') && !validatedUrl.startsWith('/')) {
          validatedUrl = 'https://' + validatedUrl
        }
        new URL(validatedUrl.startsWith('/') ? 'https://dummy' + validatedUrl : validatedUrl)
      } catch {
        toast({
          title: "Invalid URL",
          description: "Please enter a valid URL (e.g., https://example.com or /internal/path)",
          variant: "destructive",
        })
        return
      }
    }

    // Update parent's locationUrl state if setLocationUrl function is provided
    if (setLocationUrl) {
      setLocationUrl(validatedUrl || "")
    }
    
    // Calculate expires_at based on expiration option
    let expiresAt: string | null = null
    if (expirationOption === '24h') {
      const expiry = new Date()
      expiry.setHours(expiry.getHours() + 24)
      expiresAt = expiry.toISOString()
    } else if (expirationOption === 'custom' && customHours > 0) {
      const expiry = new Date()
      expiry.setHours(expiry.getHours() + customHours)
      expiresAt = expiry.toISOString()
    }
    // If 'never', expiresAt remains null
    
    // Call onSave with the validated URL, expiration, selected followers, and accepts_bids
    const followersToShare = visibility === 'followers' && useSelectiveSharing ? selectedFollowers : undefined
    onSave(validatedUrl || null, expiresAt, followersToShare, acceptsBids, category, startsAt ? new Date(startsAt).toISOString() : undefined)
  }

  useEffect(() => {
    if (open) return
    setTab("location")
    setProductTitle("")
    setProductDescription("")
    setProductPrice("")
    setProductVisibility("public")
    setContactLabel("WhatsApp")
    setContactUrl("")
    setAcceptsBuy(true)
    setAcceptsExchange(true)
    setProductFiles(null)
    setPublishing(false)
    setEditingCoordinates(false)
  }, [open])

  const handlePublish = async () => {
    if (!productTitle.trim() || !productDescription.trim()) {
      toast({ title: "Title and description are required", variant: "destructive" })
      return
    }
    if (typeof lat !== "number" || typeof lng !== "number") {
      toast({ title: "Click the map to choose a pin", variant: "destructive" })
      return
    }
    const link = contactUrl.trim()
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(link)) {
      toast({ title: "Contact link must start with http, mailto, or tel", variant: "destructive" })
      return
    }

    setPublishing(true)
    try {
      const product = await api("/api/products", {
        method: "POST",
        body: JSON.stringify({
          title: productTitle.trim(),
          description: productDescription.trim(),
          price: productPrice === "" ? null : Number(productPrice),
          lat,
          lng,
          visibility: productVisibility,
          category: productCategory,
          accepts_bids: acceptsBids,
          accepts_buy: acceptsBuy,
          accepts_exchange: acceptsExchange,
          contact_links: [{ label: contactLabel.trim() || "Contact", url: link }],
        }),
      })

      const published = {
        id: String(product.id),
        title: String(product.title || productTitle.trim()),
        lat: Number(product.lat ?? lat),
        lng: Number(product.lng ?? lng),
        expires_at: String(product.expires_at || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()),
      }

      let imageWarning = ""
      const selected = Array.from(productFiles || []).slice(0, 5)
      for (const file of selected) {
        try {
          const form = new FormData()
          form.set("file", file)
          await api(`/api/products/${product.id}/images`, { method: "POST", body: form })
        } catch (error) {
          imageWarning = error instanceof Error ? error.message : "Images could not be uploaded"
        }
      }

      onProductPublished?.(published)
      toast({
        title: "Product published",
        description: imageWarning ? `The pin is on the map. ${imageWarning}` : "It stays on the map for 7 days.",
      })
      onCancel()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not publish the product"
      if (isAuthError(error)) {
        toast({ title: "Login required", description: "Sign in to publish a product.", variant: "destructive" })
        router.push("/login")
        return
      }
      toast({ title: "Could not publish", description: message, variant: "destructive" })
    } finally {
      setPublishing(false)
    }
  }

  // Sync local URL state when parent URL changes
  useEffect(() => {
    if (locationUrl !== undefined) {
      setUrl(locationUrl || "")
    }
  }, [locationUrl])

  // Enforce expiration rules based on visibility
  useEffect(() => {
    if (visibility === 'public' && expirationOption === 'never') {
      // Public locations cannot have "never expire" - default to 24h
      setExpirationOption('24h')
    }
  }, [visibility, expirationOption])

  // Add logging to see when component renders
  console.log("LocationDialog rendering, open state:", open);

  return (
    <Dialog
      open={open}
      modal={true}
      onOpenChange={(next) => {
        console.log("Dialog onOpenChange called, next value:", next);
        console.log("Current open prop:", open);
        // Allow the dialog to close normally via buttons, but log it
        if (!next) {
          console.log("Dialog closing via onOpenChange");
          onCancel()
        }
      }}
    >
      <DialogContent 
        className="flex max-h-[90vh] w-[90vw] flex-col overflow-y-auto border border-border bg-background p-4 text-foreground shadow-xl sm:max-w-lg md:w-auto"
        onInteractOutside={(event) => {
          const target = event.target as HTMLElement | null
          if (target?.closest("[data-radix-select-content], [data-radix-popper-content-wrapper]")) return
          event.preventDefault()
        }}
      >
        <DialogHeader className="pb-2">
          <DialogTitle className="text-foreground">Save this pin</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="location">Location</TabsTrigger>
            <TabsTrigger value="sellzone">Sellzone</TabsTrigger>
          </TabsList>

        <div className="min-h-0 flex-1 overflow-y-auto pr-2">
          <TabsContent value="location" className="mt-3">
          <div className="flex flex-col gap-3 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name" className="text-foreground">
                Location Name
              </Label>
              <Input
                id="name"
                placeholder="Enter a name for this location"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                autoFocus
                className="bg-background text-foreground placeholder:text-muted-foreground border-border"
              />
            </div>

            {/* URL Section */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="url" className="text-foreground">
                Link (Optional)
              </Label>
              <div className="text-xs text-muted-foreground">
                Add a link to a website, profile, or internal page
              </div>
              <Input
                id="url"
                type="url"
                placeholder="https://example.com or /profile/user123"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="bg-background text-foreground placeholder:text-muted-foreground border-border"
              />
            </div>

            <CoordinateFields
              lat={lat}
              lng={lng}
              setLat={setLat}
              setLng={setLng}
              editing={editingCoordinates}
              onToggle={() => setEditingCoordinates((value) => !value)}
            />

              <div className="flex flex-col gap-1.5 pt-1">
              <label className="text-sm text-foreground" htmlFor="place-start">Show starting</label>
              <input id="place-start" type="datetime-local" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
              <label className="text-sm text-foreground" htmlFor="place-category">Category</label>
              <select id="place-category" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="food">Food</option>
                <option value="shop">Shop</option>
                <option value="service">Service</option>
                <option value="event">Event</option>
                <option value="other">Other</option>
              </select>
              <Label htmlFor="visibility" className="text-foreground">
                Visibility
              </Label>
              <Select 
                value={visibility} 
                onValueChange={(value: "public" | "followers" | "private") => {
                  setVisibility(value)
                  // Reset selective sharing when visibility changes
                  if (value !== 'followers') {
                    setUseSelectiveSharing(false)
                    setSelectedFollowers([])
                  }
                  // Reset accepts bids when private (but allow for public and followers)
                  if (value === 'private') {
                    setAcceptsBids(false)
                  }
                  // Force 24h expiration for public locations
                  if (value === 'public' && expirationOption === 'never') {
                    setExpirationOption('24h')
                  }
                }}
              >
                <SelectTrigger className="w-full" id="visibility">
                  <SelectValue placeholder="Select visibility" />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[2147483647] max-h-[40vh] overflow-y-auto bg-popover border border-border shadow-md pointer-events-auto" sideOffset={5}>
                  <SelectItem value="private">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                      <span>Private (only you)</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="followers">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-amber-500 rounded-full"></div>
                      <span>Followers only</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="public">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                      <span>Public (everyone)</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Accept Bids Toggle - for public and followers locations */}
              {(visibility === 'public' || visibility === 'followers') && (
              <div className={`flex flex-col gap-2 mt-3 p-3 border rounded-lg ${
                visibility === 'public' 
                  ? 'bg-green-50 dark:bg-green-950/20' 
                  : 'bg-amber-50 dark:bg-amber-950/20'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="accepts-bids" className="text-base font-medium">
                      💰 Accept Bids
                    </Label>
                    <div className="text-sm text-muted-foreground">
                      {visibility === 'public' 
                        ? 'Allow anyone to place bids on this location'
                        : 'Allow your followers to place bids on this location'
                      }
                    </div>
                  </div>
                  <Switch
                    id="accepts-bids"
                    checked={acceptsBids}
                    onCheckedChange={setAcceptsBids}
                  />
                </div>
                {acceptsBids && (
                  <div className={`text-xs mt-1 ${
                    visibility === 'public'
                      ? 'text-green-700 dark:text-green-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}>
                    ✓ {visibility === 'public' ? 'Anyone' : 'Your followers'} can submit bids with prices. You'll see all bids after 24 hours.
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Selective Follower Sharing */}
            {visibility === 'followers' && (
              <div className="flex flex-col gap-4 mt-4 p-4 border rounded-lg bg-accent/50">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="selective-sharing-new" className="text-base">
                    Share with specific followers
                  </Label>
                  <div className="text-sm text-muted-foreground">
                    Choose which followers can see this location
                  </div>
                </div>
                <Switch
                  id="selective-sharing-new"
                  checked={useSelectiveSharing}
                  onCheckedChange={(checked) => {
                    setUseSelectiveSharing(checked)
                    if (!checked) {
                      setSelectedFollowers([])
                    }
                  }}
                />
              </div>

              {useSelectiveSharing && (
                <FollowerSelector
                  selectedFollowers={selectedFollowers}
                  onSelectionChange={setSelectedFollowers}
                />
                )}
              </div>
            )}

            {/* Expiration settings - NOW SHOWN FOR ALL VISIBILITY TYPES */}
            <div className="flex flex-col gap-2 mt-2">
              <Label htmlFor="expiration" className="text-foreground">
                Auto-Delete After {visibility === 'public' && <span className="text-amber-600 dark:text-amber-400 text-xs">(Required for public)</span>}
              </Label>
              
              <Select value={expirationOption} onValueChange={(v) => setExpirationOption(v as any)}>
                <SelectTrigger className="w-full" id="expiration-all">
                  <SelectValue placeholder="Select expiration" />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[2147483647] bg-popover border border-border shadow-md pointer-events-auto" sideOffset={5}>
                  <SelectItem value="24h">24 hours {visibility === 'public' && '(Recommended)'}</SelectItem>
                  <SelectItem value="custom">Custom duration</SelectItem>
                  {visibility !== 'public' && (
                    <SelectItem value="never">Never expire (Permanent)</SelectItem>
                  )}
                </SelectContent>
              </Select>
              
              {expirationOption === 'custom' && (
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="1"
                    max="720"
                    value={customHours}
                    onChange={(e) => setCustomHours(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-24 bg-background text-foreground border-border"
                  />
                  <span className="text-sm text-muted-foreground">hours (max 720)</span>
                </div>
              )}
              
              {/* Updated privacy notice */}
              <div className="flex items-start gap-2 p-3 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-md">
                <svg className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-sm">
                  <p className="font-medium text-blue-900 dark:text-blue-100">
                    {visibility === 'public' ? 'Public Location (Must Expire)' : 
                     visibility === 'followers' ? 'Followers-Only Location' : 
                     'Private Location'}
                  </p>
                  <p className="text-blue-700 dark:text-blue-300 mt-1">
                    {visibility === 'public' 
                      ? expirationOption === '24h'
                        ? 'Public locations must expire for privacy and security. This location will be deleted after 24 hours.'
                        : `Public locations must expire for privacy. This location will be deleted after ${customHours} hour${customHours !== 1 ? 's' : ''}.`
                      : expirationOption === 'never' 
                        ? `This ${visibility} location will remain until you manually delete it.`
                        : expirationOption === '24h'
                        ? 'Location will be automatically deleted after 24 hours.'
                        : `Location will be automatically deleted after ${customHours} hour${customHours !== 1 ? 's' : ''}.`
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>
          </TabsContent>

          <TabsContent value="sellzone" className="mt-3">
            <div className="flex flex-col gap-3 py-2">
              <p className="text-xs text-muted-foreground">
                Publish what you are selling at this pin. The ad stays on the map for 7 days.
              </p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-title">Title</Label>
                <Input id="product-title" value={productTitle} onChange={(event) => setProductTitle(event.target.value)} placeholder="What are you selling?" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-description">Description</Label>
                <textarea
                  id="product-description"
                  value={productDescription}
                  onChange={(event) => setProductDescription(event.target.value)}
                  placeholder="Condition, price details, when you can meet"
                  className="min-h-24 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-price">Price (optional)</Label>
                <Input id="product-price" type="number" min="0" step="0.01" value={productPrice} onChange={(event) => setProductPrice(event.target.value)} />
              </div>
              <CoordinateFields
                lat={lat}
                lng={lng}
                setLat={setLat}
                setLng={setLng}
                editing={editingCoordinates}
                onToggle={() => setEditingCoordinates((value) => !value)}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-category">Category</Label>
                <select id="product-category" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={productCategory} onChange={(event) => setProductCategory(event.target.value)}>
                  <option value="food">Food</option>
                  <option value="shop">Shop</option>
                  <option value="service">Service</option>
                  <option value="event">Event</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-visibility">Who can view</Label>
                <Select value={productVisibility} onValueChange={(value: "public" | "followers") => setProductVisibility(value)}>
                  <SelectTrigger id="product-visibility"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper" className="z-[2147483647]">
                    <SelectItem value="public">Public</SelectItem>
                    <SelectItem value="followers">Followers</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="contact-label">Contact label</Label>
                  <Input id="contact-label" value={contactLabel} onChange={(event) => setContactLabel(event.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="contact-url">Contact link</Label>
                  <Input id="contact-url" placeholder="https://, mailto:, or tel:" value={contactUrl} onChange={(event) => setContactUrl(event.target.value)} />
                </div>
              </div>
              <div className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="product-bids">Bids</Label>
                  <Switch id="product-bids" checked={acceptsBids} onCheckedChange={setAcceptsBids} />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="product-buy">Buy</Label>
                  <Switch id="product-buy" checked={acceptsBuy} onCheckedChange={setAcceptsBuy} />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="product-exchange">Exchange</Label>
                  <Switch id="product-exchange" checked={acceptsExchange} onCheckedChange={setAcceptsExchange} />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-images">Images (up to 5)</Label>
                <Input id="product-images" type="file" accept="image/*" multiple onChange={(event) => setProductFiles(event.target.files)} />
              </div>
            </div>
          </TabsContent>
        </div>
        </Tabs>
        
        <DialogFooter className="mt-4 flex justify-end gap-2 border-t pt-4">
          <Button
            variant="outline"
            onClick={onCancel}
            aria-label="Cancel"
            className="border-border text-foreground bg-transparent"
          >
            Cancel
          </Button>
          {tab === "sellzone" ? (
            <Button
              onClick={handlePublish}
              aria-label="Publish product"
              disabled={publishing || !productTitle.trim() || !productDescription.trim() || !contactUrl.trim()}
            >
              {publishing ? "Publishing..." : "Publish for 7 days"}
            </Button>
          ) : (
            <Button 
              onClick={handleSave} 
              aria-label="Save Location" 
              className="text-foreground"
              disabled={!locationName.trim()}
            >
              Save Location
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
