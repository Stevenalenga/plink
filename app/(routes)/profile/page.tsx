"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MapPin, Settings, Store, Trash2, Users, UserPlus, Edit3, DollarSign } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { ShareButton } from "@/components/share-button"
import { ProfileEditor } from "@/components/profile-editor"
import { supabase } from "@/lib/supabase"
import { api } from "@/lib/api"
import { MyBidsPanel } from "@/components/MyBidsPanel"
import { useToast } from "@/hooks/use-toast"
import type { Tables } from "@/lib/supabase"
import { formatLocation } from "@/lib/format-coordinates"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { LocationEditDialog } from "@/components/LocationEditDialog"
import { personName } from "@/lib/person-name"

type Location = Tables["locations"]
type ProductAd = {
  id: string
  title: string
  price: number | null
  currency: string
  status: string
  visibility: string
  lat: number
  lng: number
  expires_at: string
}

export default function ProfilePage() {
  const { user, isAuthenticated, signOut, isLoading } = useUser()
  const [locations, setLocations] = useState<Location[]>([])
  const [products, setProducts] = useState<ProductAd[]>([])
  const [isDataLoading, setIsDataLoading] = useState(true)
  const [shareReceipts, setShareReceipts] = useState(true)
  const [receiptsReady, setReceiptsReady] = useState(false)
  const [followersCount, setFollowersCount] = useState(0)
  const [followingCount, setFollowingCount] = useState(0)
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login")
    }
  }, [isAuthenticated, router, isLoading])

  useEffect(() => {
    const fetchUserData = async () => {
      if (!user) return

      try {
        setIsDataLoading(true)

        // Fetch user's locations
        const { data: locationData, error: locationError } = await supabase
          .from("locations")
          .select("*")
          .eq("user_id", user.id)

        if (locationError) throw locationError
        setLocations(locationData || [])

        try {
          const ads = await api("/api/products?scope=mine")
          setProducts(Array.isArray(ads) ? ads : [])
        } catch {
          setProducts([])
        }

        // Fetch follower counts
        const { count: followers, error: followersError } = await supabase
          .from("followers")
          .select("*", { count: "exact", head: true })
          .eq("following_id", user.id)

        if (followersError) throw followersError
        setFollowersCount(followers || 0)

        const { count: following, error: followingError } = await supabase
          .from("followers")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", user.id)

        if (followingError) throw followingError
        setFollowingCount(following || 0)
      } catch (error: any) {
        toast({
          title: "Error loading profile data",
          description: error.message,
          variant: "destructive",
        })
      } finally {
        setIsDataLoading(false)
      }
    }

    if (user) {
      fetchUserData()
    }
  }, [user, toast])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    api("/api/settings/receipts")
      .then((data) => {
        if (!cancelled) setShareReceipts(data.share !== false)
      })
      .catch(() => {
        if (!cancelled) setShareReceipts(true)
      })
      .finally(() => {
        if (!cancelled) setReceiptsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const updateReceipts = async (share: boolean) => {
    const previous = shareReceipts
    setShareReceipts(share)
    try {
      await api("/api/settings/receipts", { method: "PATCH", body: JSON.stringify({ share }) })
    } catch (err) {
      setShareReceipts(previous)
      toast({
        title: "Could not save that setting",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      })
    }
  }

  const deleteProduct = async (id: string) => {
    if (!window.confirm("Remove this ad? Its end date is not extended. Bids and requests on it will be removed.")) return
    try {
      await api(`/api/products/${id}`, { method: "DELETE" })
      setProducts((prev) => prev.filter((product) => product.id !== id))
      toast({
        title: "Ad removed",
        description: "The Sellzone ad has been removed",
      })
    } catch (error: any) {
      toast({
        title: "Error removing ad",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const deleteLocation = async (id: string) => {
    try {
      const { error } = await supabase.from("locations").delete().eq("id", id)

      if (error) throw error

      // Update local state
      setLocations((prev) => prev.filter((location) => location.id !== id))

      toast({
        title: "Location deleted",
        description: "The location has been removed",
      })
    } catch (error: any) {
      toast({
        title: "Error deleting location",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const [editingLocation, setEditingLocation] = useState<Location | null>(null)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)

  const updateLocation = async (locationId: string, updates: { name: string; url?: string; description?: string; visibility: 'public' | 'followers' | 'private'; expires_at?: string | null; selectedFollowers?: string[]; category?: string; starts_at?: string }) => {
    try {
      // Use API endpoint to handle both location and followers updates
      const session = await supabase.auth.getSession()
      const token = session.data.session?.access_token

      if (!token) throw new Error('Not authenticated')

      const response = await fetch(`/api/locations/${locationId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || error.message || 'Failed to update location')
      }

      const updatedLocation = await response.json()

      // Update local state
      setLocations(prev => prev.map(loc => 
        loc.id === locationId 
          ? { ...loc, ...updatedLocation }
          : loc
      ))

      toast({
        title: "Location updated",
        description: "Your changes have been saved",
      })
    } catch (error: any) {
      toast({
        title: "Error updating location",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const handleEditLocation = (location: Location) => {
    setEditingLocation(location)
    setIsEditDialogOpen(true)
  }

  const handleSaveEdit = (updates: { name: string; url?: string; description?: string; visibility: 'public' | 'followers' | 'private'; expires_at?: string | null; selectedFollowers?: string[]; category?: string; starts_at?: string }) => {
    if (editingLocation) {
      updateLocation(editingLocation.id, updates)
    }
    setIsEditDialogOpen(false)
    setEditingLocation(null)
  }

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login")
    }
  }, [isAuthenticated, router, isLoading])

  useEffect(() => {
    const fetchUserData = async () => {
      if (!user) return

      try {
        setIsDataLoading(true)

        // Fetch user's locations
        const { data: locationData, error: locationError } = await supabase
          .from("locations")
          .select("*")
          .eq("user_id", user.id)

        if (locationError) throw locationError
        setLocations(locationData || [])

        try {
          const ads = await api("/api/products?scope=mine")
          setProducts(Array.isArray(ads) ? ads : [])
        } catch {
          setProducts([])
        }

        // Fetch follower counts
        const { count: followers, error: followersError } = await supabase
          .from("followers")
          .select("*", { count: "exact", head: true })
          .eq("following_id", user.id)

        if (followersError) throw followersError
        setFollowersCount(followers || 0)

        const { count: following, error: followingError } = await supabase
          .from("followers")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", user.id)

        if (followingError) throw followingError
        setFollowingCount(following || 0)
      } catch (error: any) {
        toast({
          title: "Error loading profile data",
          description: error.message,
          variant: "destructive",
        })
      } finally {
        setIsDataLoading(false)
      }
    }

    if (user) {
      fetchUserData()
    }
  }, [user, toast])

  if (isLoading || !isAuthenticated) {
    return null
  }

  return (
    <div className="container py-8">
      <div className="flex flex-col md:flex-row gap-8">
        <div className="md:w-1/3">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-2xl font-bold">
                  {personName(user?.user_metadata, user?.email).charAt(0)}
                </div>
                <div>
                  <CardTitle>{personName(user?.user_metadata, user?.email)}</CardTitle>
                  <CardDescription>{user?.email}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>{locations.length} Saved Locations</span>
                </div>
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-muted-foreground" />
                  <span>{products.length} Sellzone ads</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <Button variant="link" className="p-0 h-auto" asChild>
                    <a href="/followers">{followersCount} Followers</a>
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-muted-foreground" />
                  <Button variant="link" className="p-0 h-auto" asChild>
                    <a href="/following">{followingCount} Following</a>
                  </Button>
                </div>
                <ProfileEditor />
                <ShareButton title={personName(user?.user_metadata, user?.email)} url={`/users/${user?.id || ""}`} />
                <div className="flex items-center justify-between gap-3 border-t pt-3">
                  <div>
                    <p className="text-sm font-medium">Message receipts</p>
                    <p className="text-xs text-muted-foreground">Show when messages are delivered and read.</p>
                  </div>
                  <Switch
                    checked={shareReceipts}
                    disabled={!receiptsReady}
                    onCheckedChange={updateReceipts}
                    aria-label="Show when messages are delivered and read"
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              <Button variant="outline" className="w-full" asChild>
                <a href="/profile/edit">
                  <Settings className="h-4 w-4 mr-2" />
                  Edit Profile
                </a>
              </Button>
              <Button variant="destructive" className="w-full" onClick={signOut}>
                Logout
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="md:w-2/3">
          <Tabs defaultValue="locations">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1.5">
              <TabsTrigger value="locations" className="px-3 py-2.5">My Locations</TabsTrigger>
              <TabsTrigger value="sellzone" className="px-3 py-2.5">Sellzone</TabsTrigger>
              <TabsTrigger value="bids" className="px-3 py-2.5">My Bids</TabsTrigger>
            </TabsList>
            <TabsContent value="locations" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle>Saved Locations</CardTitle>
                  <CardDescription>Manage your saved locations</CardDescription>
                </CardHeader>
                <CardContent>
                  {isDataLoading ? (
                    <div className="text-center py-4">Loading...</div>
                  ) : locations.length === 0 ? (
                    <div className="text-center py-4 text-muted-foreground">You haven't saved any locations yet</div>
                  ) : (
                    <div className="grid gap-4">
                      {locations.map((location) => (
                        <div key={location.id} className="flex flex-col gap-3 rounded-lg border p-4 hover:bg-accent sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <h4 className="font-medium">{location.name}</h4>
                              {location.url && (
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                  🔗 Link
                                </span>
                              )}
                              {/* Show expiration badge for ALL locations with expires_at */}
                              {(location as any).expires_at && (
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200">
                                  ⏱️ {(() => {
                                    const expiresAt = new Date((location as any).expires_at)
                                    const now = new Date()
                                    const diffMs = expiresAt.getTime() - now.getTime()
                                    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
                                    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))
                                    
                                    if (diffHours > 0) return `${diffHours}h ${diffMinutes}m left`
                                    if (diffMinutes > 0) return `${diffMinutes}m left`
                                    return 'Expiring soon'
                                  })()}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {formatLocation(location.lat, location.lng)}
                            </p>
                            {location.url && (
                              <p className="text-xs text-muted-foreground mt-1">
                                Link: {location.url.startsWith('http') ? location.url.replace(/^https?:\/\//, '') : location.url}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-xs text-muted-foreground capitalize">{location.visibility}</p>
                              {(location as { starts_at?: string | null }).starts_at && new Date((location as { starts_at?: string }).starts_at || "").getTime() > Date.now() ? (
                                <p className="text-xs text-muted-foreground">· Scheduled</p>
                              ) : null}
                              {(location as any).expires_at && (
                                <p className="text-xs text-muted-foreground">
                                  • Expires {new Date((location as any).expires_at).toLocaleString()}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 sm:ml-4">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                // Center map on this location
                                router.push(`/map?lat=${location.lat}&lng=${location.lng}`)
                              }}
                            >
                              <MapPin className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => handleEditLocation(location)}
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <ShareButton
                              title={location.name}
                              text={location.name}
                              url={`/map?lat=${location.lat}&lng=${location.lng}`}
                              variant="ghost"
                              label="icon"
                            />
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => deleteLocation(location.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="sellzone" className="mt-4">
              <Card>
                <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Sellzone ads</CardTitle>
                    <CardDescription>Your product ads, including ones that have expired</CardDescription>
                  </div>
                  <Button size="sm" onClick={() => router.push("/sellzone/new")}>New ad</Button>
                </CardHeader>
                <CardContent>
                  {isDataLoading ? (
                    <div className="text-center py-4">Loading...</div>
                  ) : products.length === 0 ? (
                    <div className="text-center py-4 text-muted-foreground">You have not published an ad yet</div>
                  ) : (
                    <div className="grid gap-4">
                      {products.map((product) => {
                        const endingSoon = product.status === "active" && new Date(product.expires_at).getTime() - Date.now() < 24 * 60 * 60 * 1000
                        return (
                          <div key={product.id} className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <h4 className="font-medium">{product.title}</h4>
                              <p className="text-sm text-muted-foreground">
                                {product.price != null ? `${product.currency} ${product.price} · ` : ""}
                                <span className="capitalize">{product.status}</span>
                                {endingSoon ? " · ending within 24 hours" : ""}
                                {" · "}
                                {new Date(product.expires_at).toLocaleString()}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <Button variant="ghost" size="sm" onClick={() => router.push(`/sellzone/${product.id}`)}>
                                Open
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => router.push(`/sellzone/${product.id}/edit`)}>
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => router.push(`/map?lat=${product.lat}&lng=${product.lng}`)}>
                                <MapPin className="h-4 w-4" />
                              </Button>
                              <ShareButton
                                title={product.title}
                                text={product.title}
                                url={`/sellzone/${product.id}`}
                                variant="ghost"
                                label="icon"
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteProduct(product.id)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="bids" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-green-600" />
                    My Bids
                  </CardTitle>
                  <CardDescription>View and manage all your submitted bids</CardDescription>
                </CardHeader>
                <CardContent>
                  <MyBidsPanel />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <LocationEditDialog
        isOpen={isEditDialogOpen}
        location={editingLocation}
        onClose={() => {
          setIsEditDialogOpen(false)
          setEditingLocation(null)
        }}
        onSave={handleSaveEdit}
      />
    </div>
  )
}
