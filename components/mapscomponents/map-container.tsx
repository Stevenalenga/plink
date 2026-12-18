"use client"
import { useEffect, useRef, useState, useCallback } from "react"
import { useUser } from "@/hooks/use-user"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { NEXT_PUBLIC_GOOGLE_MAPS_API_KEY } from "@/app/env"
import { useRouter, useSearchParams } from "next/navigation"
import { formatLocation } from "@/lib/format-coordinates"
import { LiveLocation } from "./live-location"
import { LocationControl } from "./location-control.tsx"
import { Input } from "@/components/ui/input"
import SearchMarker, { type SearchMarkerOptions } from "./markers/SearchMarker"
import SavedLocationMarker from "./markers/SavedLocationMarker"
import ProductMarker from "./markers/ProductMarker"
import { LocationDialog } from "./location-dialog"
import { LocationEditDialog } from "@/components/LocationEditDialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { UserSearchComponent } from "@/components/UserSearchComponent"
import { Users } from "lucide-react"
import { RouteDrawer } from "./route-components/route-drawer"
import { RouteDialog } from "./route-components/route-dialog"
import { RouteNavigationControls } from "./route-components/route-navigation-controls"
import { SavedRoutesPanel } from "./route-components/saved-routes-panel"
import { UnifiedAddDialog } from "./unified-add-dialog"
import { useRouteNavigation } from "@/hooks/use-route-navigation"
import { SavedRoute, RouteWaypoint } from "@/types"
import { BidDialog } from "@/components/BidDialog"
import { BidsPanel } from "@/components/BidsPanel"
import { MyBidsPanel } from "@/components/MyBidsPanel"
import { ChatSheet } from "@/components/chat/chat-sheet"
import type { ChatPerson } from "@/components/chat/chat-window"
import { Button } from "@/components/ui/button"
import { DollarSign } from "lucide-react"
import { MapPinFilter, defaultMapPinFilters, type MapPinFilters } from "./map-pin-filter"
import { sellAdInRegion } from "@/lib/map-regions"
import { sharePage } from "@/lib/share"
import { api } from "@/lib/api"
import { BookmarkDialog, BookmarkPanel, type BookmarkCollection } from "./bookmark-controls"
import { ReportDialog, type ReportTarget } from "@/components/safety-controls"
import { ResponsesPanel } from "@/components/responses-panel"
import { OwnerStats, startBoost } from "@/components/owner-stats"

// Minimal global declarations to satisfy TS when Google Maps JS API loads at runtime
declare global {
  interface Window {
    // keep it as any to avoid compilation dependency on @types/google.maps
    google: any
  }
}

type Location = {
  id: string
  name: string
  lat: number
  lng: number
  visibility: 'public' | 'followers' | 'private'
  user_id: string
  url?: string | null
  accepts_bids?: boolean
  users?: {
    id: string
    name: string
    avatar_url: string | null
  }
}

const PREVIEW_ICONS = {
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  save: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  bid: '<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  bids: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  report: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
  comments: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
}

function previewIcon(id: string, label: string, paths: string, filled = false) {
  const color = filled ? "white" : "#111827"
  const background = filled ? "#111827" : "white"
  return `<span style="position:relative;display:inline-flex;">
    <button
      id="${id}"
      type="button"
      title="${label}"
      aria-label="${label}"
      style="width:36px;height:36px;border-radius:999px;border:1px solid #d1d5db;background:${background};color:${color};display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;"
      onmouseenter="this.nextElementSibling.style.opacity='1'"
      onmouseleave="this.nextElementSibling.style.opacity='0'"
      onfocus="this.nextElementSibling.style.opacity='1'"
      onblur="this.nextElementSibling.style.opacity='0'"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>
    </button>
    <span style="position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);background:#111827;color:white;font-size:12px;line-height:1;padding:4px 8px;border-radius:6px;white-space:nowrap;opacity:0;pointer-events:none;z-index:2;">${label}</span>
  </span>`
}

// Mock route data for demonstration
const mockRoutes = {
  "1": {
    id: "1",
    name: "Central Park Loop",
    points: [
      { lat: 40.7812, lng: -73.9665 },
      { lat: 40.7682, lng: -73.9719 },
      { lat: 40.7642, lng: -73.9546 },
      { lat: 40.7744, lng: -73.953 },
    ],
  },
  "2": {
    id: "2",
    name: "Brooklyn Bridge Walk",
    points: [
      { lat: 40.7127, lng: -74.0134 },
      { lat: 40.7061, lng: -73.9969 },
    ],
  },
  "3": {
    id: "3",
    name: "High Line Stroll",
    points: [
      { lat: 40.748, lng: -74.0048 },
      { lat: 40.7465, lng: -74.0063 },
      { lat: 40.742, lng: -74.008 },
      { lat: 40.74, lng: -74.0094 },
      { lat: 40.7395, lng: -74.0076 },
    ],
  },
}

// Function to load Google Maps script
const loadGoogleMapsScript = (apiKey: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    // Check if Google Maps is already fully loaded
    if (typeof window !== "undefined" && window.google && window.google.maps && window.google.maps.Map) {
      resolve()
      return
    }

    // Check if script is already being loaded
    const existingScript = document.querySelector('script[src*="maps.googleapis.com"]')
    if (existingScript) {
      // Poll for API readiness with timeout
      let attempts = 0
      const maxAttempts = 200 // 10 seconds at 50ms intervals
      const checkApiReady = () => {
        if (window.google && window.google.maps && window.google.maps.Map) {
          resolve()
        } else if (attempts >= maxAttempts) {
          reject(new Error("Google Maps API not fully loaded after waiting for existing script"))
        } else {
          attempts++
          setTimeout(checkApiReady, 50)
        }
      }
      checkApiReady()
      existingScript.addEventListener("error", () => reject(new Error("Existing Google Maps script failed to load")))
      return
    }

    // Create and load new script
    const script = document.createElement("script")
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&loading=async`
    script.async = true
    script.defer = true
    
    let loadAttempts = 0
    const maxLoadAttempts = 200 // 10 seconds
    
    const checkAfterLoad = () => {
      if (window.google && window.google.maps && window.google.maps.Map) {
        resolve()
      } else if (loadAttempts >= maxLoadAttempts) {
        reject(new Error("Google Maps API not fully loaded after 10 seconds"))
      } else {
        loadAttempts++
        setTimeout(checkAfterLoad, 50)
      }
    }
    
    script.onload = () => {
      // Start polling immediately after script loads
      checkAfterLoad()
    }
    
    script.onerror = () => reject(new Error("Failed to load Google Maps script from Google servers"))
    
    document.head.appendChild(script)
  })
}

export function MapContainer() {
  const mapRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<any | null>(null)
  const [markers, setMarkers] = useState<Location[]>([])
  const [productPins, setProductPins] = useState<Array<{ id: string; title: string; lat: number; lng: number; expires_at: string }>>([])
  const productLoadRequest = useRef(0)
  const recentProductPins = useRef<Array<{ id: string; title: string; lat: number; lng: number; expires_at: string }>>([])
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [visibility, setVisibility] = useState<"public" | "followers" | "private">("private")
  const [locationName, setLocationName] = useState("")
  const [locationUrl, setLocationUrl] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isLocationEnabled, setIsLocationEnabled] = useState(false)
  // Explicit UI state to force-open dialog (start closed)
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState<boolean>(false)
  const [isSearchDialogOpen, setIsSearchDialogOpen] = useState<boolean>(false)
  const { user, isAuthenticated } = useUser()
  const { toast } = useToast()
  const router = useRouter()
  const searchParams = useSearchParams()

  // Directions state
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null)
  const [destination, setDestination] = useState<{ lat: number; lng: number } | null>(null)
  const [travelMode, setTravelMode] = useState<"DRIVING" | "WALKING" | "BICYCLING" | "TRANSIT">("DRIVING")
  const [routeInfo, setRouteInfo] = useState<{ distanceText: string; durationText: string } | null>(null)
  const directionsRendererRef = useRef<any | null>(null)
  const directionsServiceRef = useRef<any | null>(null)
  const [isNavigating, setIsNavigating] = useState(false)

  // Search marker customization state (color and size)
  const [searchMarkerOptions, setSearchMarkerOptions] = useState<SearchMarkerOptions>({
    color: "#3b82f6",
    size: 10,
  })
  const [searchMarkerPosition, setSearchMarkerPosition] = useState<{ lat: number; lng: number } | null>(null)

  // Route drawing and navigation state
  const [isDrawingRoute, setIsDrawingRoute] = useState(false)
  const [routeWaypoints, setRouteWaypoints] = useState<RouteWaypoint[]>([])
  const [routeName, setRouteName] = useState("")
  const [routeDescription, setRouteDescription] = useState("")
  const [routeUrl, setRouteUrl] = useState("")
  const [routeVisibility, setRouteVisibility] = useState<"public" | "followers" | "private">("private")
  const [isSaveRouteDialogOpen, setIsSaveRouteDialogOpen] = useState(false)
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([])
  const [isRoutesLoading, setIsRoutesLoading] = useState(false)
  const [showRoutesPanel, setShowRoutesPanel] = useState(false)
  const [calculatedDistance, setCalculatedDistance] = useState<number | undefined>(undefined)
  const [calculatedDuration, setCalculatedDuration] = useState<number | undefined>(undefined)
  
  // Unified add dialog state
  const [isUnifiedDialogOpen, setIsUnifiedDialogOpen] = useState(false)
  
  // Bidding state
  const [isBidDialogOpen, setIsBidDialogOpen] = useState(false)
  const [selectedLocationForBid, setSelectedLocationForBid] = useState<Location | null>(null)
  const [showMyBidsPanel, setShowMyBidsPanel] = useState(false)
  const [showBidsPanel, setShowBidsPanel] = useState(false)
  const [selectedLocationForBidsPanel, setSelectedLocationForBidsPanel] = useState<Location | null>(null)
  const [chatPerson, setChatPerson] = useState<ChatPerson | null>(null)
  const [editingMapLocation, setEditingMapLocation] = useState<Location | null>(null)
  const [pinFilters, setPinFilters] = useState<MapPinFilters>(defaultMapPinFilters)
  const [collections, setCollections] = useState<BookmarkCollection[]>([])
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null)
  const [bookmarkLocation, setBookmarkLocation] = useState<Location | null>(null)
  const [bookmarkNotice, setBookmarkNotice] = useState("")
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [responsePlace, setResponsePlace] = useState<{ id: string; name: string; ownerId: string } | null>(null)
  
  // Navigation hook
  const routeNavigation = useRouteNavigation()

  // Use refs for objects that need to persist between renders but don't affect rendering
  const infoWindows = useRef<Map<string, any>>(new Map())
  // temp search marker is moved to its own component; retain ref for imperative access if needed
  const tempMarkerRef = useRef<any | null>(null)
  const routePolylineRef = useRef<any | null>(null)

  const [searchInput, setSearchInput] = useState("")
  const autocompleteService = useRef<any | null>(null)
  const [suggestions, setSuggestions] = useState<any[]>([])
  const placesService = useRef<any | null>(null)

  // Persist last computed route payload for saving
  const lastDirectionsResultRef = useRef<any | null>(null)

  const loadLocations = useCallback(async () => {
    try {
      setIsLoading(true)
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      const response = await fetch("/api/locations", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const body = await response.json().catch(() => [])
      if (!response.ok) {
        throw new Error(typeof body?.error === "string" ? body.error : "Failed to load locations")
      }
      setMarkers(Array.isArray(body) ? body : [])
    } catch (error: any) {
      console.error("Error loading locations:", error)
      toast({
        title: "Error loading locations",
        description: error.message || "Failed to load locations",
        variant: "destructive",
      })
      setMarkers([])
    } finally {
      setIsLoading(false)
    }
  }, [toast])

  const saveMapLocation = useCallback(async (updates: { name: string; url?: string | null; visibility: "public" | "followers" | "private"; expires_at?: string | null; selectedFollowers?: string[]; category?: string }) => {
    if (!editingMapLocation) return
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) {
      toast({ title: "Login required", description: "Sign in to update this place.", variant: "destructive" })
      return
    }
    const response = await fetch(`/api/locations/${editingMapLocation.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(updates),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) {
      toast({ title: "Could not update the place", description: body.error || "Try again.", variant: "destructive" })
      return
    }
    infoWindows.current.get(editingMapLocation.id)?.close()
    infoWindows.current.delete(editingMapLocation.id)
    setEditingMapLocation(null)
    await loadLocations()
    toast({ title: "Place updated", description: "Who can see this place has been saved." })
  }, [editingMapLocation, loadLocations, toast])

  // Function to create/update the temporary search marker position
  const createTempMarker = useCallback(
    (position: { lat: number; lng: number }) => {
      if (!map) return
      setSearchMarkerPosition(position)
    },
    [map],
  )

  // Helper function to calculate distance between two points (Haversine formula)
  const calculateDistance = useCallback((lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371e3 // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180
    const φ2 = (lat2 * Math.PI) / 180
    const Δφ = ((lat2 - lat1) * Math.PI) / 180
    const Δλ = ((lng2 - lng1) * Math.PI) / 180

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return R * c // Distance in meters
  }, [])

  // Function to show temporary marker on map
  const showTemporaryMarker = useCallback((position: {lat: number, lng: number}, title: string, color: string) => {
    if (!map || !window.google) return
    
    const marker = new window.google.maps.Marker({
      position,
      map,
      title,
      animation: window.google.maps.Animation.BOUNCE,
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        fillColor: color,
        fillOpacity: 0.8,
        strokeWeight: 2,
        strokeColor: "#ffffff",
        scale: 10,
      },
    })
    
    tempMarkersRef.current.push(marker)
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
      marker.setMap(null)
      tempMarkersRef.current = tempMarkersRef.current.filter(m => m !== marker)
    }, 3000)
  }, [map])

  // Function to handle manual route creation
  const handleManualRouteCreated = useCallback((waypoints: {lat: number, lng: number, name?: string}[]) => {
    // Calculate total distance
    let totalDistance = 0
    for (let i = 0; i < waypoints.length - 1; i++) {
      totalDistance += calculateDistance(
        waypoints[i].lat,
        waypoints[i].lng,
        waypoints[i + 1].lat,
        waypoints[i + 1].lng
      )
    }
    
    // Estimate duration (assume average speed of 5 km/h for walking)
    const durationMinutes = Math.round((totalDistance / 1000) * 12) // 12 minutes per km
    
    setCalculatedDistance(totalDistance)
    setCalculatedDuration(durationMinutes)
    
    // Convert to RouteWaypoint format
    const routePoints: RouteWaypoint[] = waypoints.map((wp, index) => ({
      lat: wp.lat,
      lng: wp.lng,
      name: wp.name,
      order: index
    }))
    
    setRouteWaypoints(routePoints)
    
    // Draw the route on the map
    if (map && window.google) {
      // Clear previous route
      if (routePolylineRef.current) {
        routePolylineRef.current.setMap(null)
      }
      
      // Create new polyline
      const path = waypoints.map(wp => ({lat: wp.lat, lng: wp.lng}))
      routePolylineRef.current = new window.google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: "#3b82f6",
        strokeOpacity: 0.8,
        strokeWeight: 6,
        map,
      })
      
      // Fit bounds to show entire route
      const bounds = new window.google.maps.LatLngBounds()
      path.forEach(point => bounds.extend(point))
      map.fitBounds(bounds)
    }
    
    // Open save dialog
    setIsSaveRouteDialogOpen(true)
    
    toast({
      title: "Route created",
      description: `${waypoints.length} waypoints, ${(totalDistance / 1000).toFixed(2)}km`,
    })
  }, [map, calculateDistance, toast])

  // Function to display a route on the map
  const displayRoute = useCallback(
    (routeId: string) => {
      if (!map) return

      // Clear previous route if any
      if (routePolylineRef.current) {
        routePolylineRef.current.setMap(null)
      }
      // Clear previous route markers
      routeMarkersRef.current.forEach((marker) => marker.setMap(null))
      routeMarkersRef.current = []

      // Get route data
      const route = mockRoutes[routeId as keyof typeof mockRoutes]
      if (!route) {
        toast({
          title: "Route not found",
          description: `Could not find route with ID ${routeId}`,
          variant: "destructive",
        })
        return
      }

      // Create path for polyline
      const path = route.points.map((point) => ({ lat: point.lat, lng: point.lng }))

      // Create polyline
      routePolylineRef.current = new window.google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: "#3b82f6",
        strokeOpacity: 1.0,
        strokeWeight: 4,
        map,
      })

      // Add markers for start and end points
      const startMarker = new window.google.maps.Marker({
        position: path[0],
        map,
        title: "Start",
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          fillColor: "#22c55e", // Green for start
          fillOpacity: 1,
          strokeWeight: 2,
          strokeColor: "#ffffff",
          scale: 8,
        },
      })
      const endMarker = new window.google.maps.Marker({
        position: path[path.length - 1],
        map,
        title: "End",
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          fillColor: "#ef4444", // Red for end
          fillOpacity: 1,
          strokeWeight: 2,
          strokeColor: "#ffffff",
          scale: 8,
        },
      })
      routeMarkersRef.current.push(startMarker, endMarker)

      // Add waypoint markers
      for (let i = 1; i < path.length - 1; i++) {
        const waypointMarker = new window.google.maps.Marker({
          position: path[i],
          map,
          title: `Waypoint ${i}`,
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            fillColor: "#f59e0b", // Amber for waypoints
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: "#ffffff",
            scale: 6,
          },
        })
        routeMarkersRef.current.push(waypointMarker)
      }

      // Fit map to route bounds
      const bounds = new window.google.maps.LatLngBounds()
      path.forEach((point) => bounds.extend(point))
      map.fitBounds(bounds)

      // Show route info
      toast({
        title: `Route: ${route.name}`,
        description: `Displaying route with ${path.length} points`,
      })
    },
    [map, toast],
  )

  // Initialize map only once
  useEffect(() => {
    if (!NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
      toast({
        title: "Configuration Error",
        description: "Google Maps API key is not configured",
        variant: "destructive",
      })
      setIsLoading(false)
      return
    }

    let googleMap: any | null = null
    const initializeMap = async () => {
      if (!mapRef.current) {
        console.error("mapRef is not attached to a DOM element.")
        setIsLoading(false)
        return
      }

      try {
        // Load Google Maps script with robust error handling
        await loadGoogleMapsScript(NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string)

        // Final verification before creating map
        if (!window.google || !window.google.maps || !window.google.maps.Map) {
          throw new Error("Google Maps API verification failed - please check your API key and network connection")
        }

        // Create the map
        googleMap = new window.google.maps.Map(mapRef.current, {
          center: { lat: 40.7128, lng: -74.0060 }, // Default to NYC
          zoom: 10,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          styles: [
            {
              featureType: "poi",
              elementType: "labels",
              stylers: [{ visibility: "off" }],
            },
          ],
        })

        setMap(googleMap)
        requestAnimationFrame(() => {
          window.google?.maps?.event?.trigger(googleMap, "resize")
        })

        // Initialize services
        placesService.current = new window.google.maps.places.PlacesService(googleMap)
        autocompleteService.current = new window.google.maps.places.AutocompleteService()

        // Initialize Directions services
        directionsServiceRef.current = new window.google.maps.DirectionsService()
        directionsRendererRef.current = new window.google.maps.DirectionsRenderer({
          map: googleMap,
          suppressMarkers: false,
          preserveViewport: false,
          polylineOptions: {
            strokeColor: "#2563eb",
            strokeWeight: 5,
          },
        })

        // Add click listener to map
        googleMap.addListener("click", (event: any) => {
          console.log("=== MAP CLICK EVENT ===");
          console.log("Event:", event);
          console.log("Has latLng:", !!event.latLng);
          
          if (!event.latLng) {
            console.log("No latLng, returning");
            return;
          }

          const clickedPosition = {
            lat: event.latLng.lat(),
            lng: event.latLng.lng(),
          }
          
          console.log("Map clicked at coordinates:", clickedPosition)
          console.log("Current isSaveDialogOpen state:", isSaveDialogOpen);
          
          // Update all state at once using batched updates
          setLocationName("")
          setLocationUrl("")
          setVisibility("private")
          setSearchMarkerPosition(clickedPosition)
          setSelectedLocation(clickedPosition)
          setIsSaveDialogOpen(true)
          
          console.log("Dialog state set to open, new value should be true")
        })
        
        // Clear loading state
        setIsLoading(false)

      } catch (error: any) {
        console.error("Google Maps initialization failed:", error)
        toast({
          title: "Map Loading Failed",
          description: error.message || "Unable to load Google Maps. Please check your connection and try again.",
          variant: "destructive",
        })
        setIsLoading(false)
      }
    }

    initializeMap()

    // Cleanup function
    return () => {
      // Clear all info windows
      infoWindows.current.forEach((window) => window.close())
      infoWindows.current.clear()
      
      // Clear directions if active
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null)
      }
    }
  }, [isAuthenticated, toast])

  // Check for URL parameters to center the map or display a route
  useEffect(() => {
    if (!map) return

    const lat = searchParams.get("lat")
    const lng = searchParams.get("lng")
    const routeId = searchParams.get("route")

    if (lat && lng) {
      const position = {
        lat: Number.parseFloat(lat),
        lng: Number.parseFloat(lng),
      }
      // Center map on the specified location
      map.panTo(position)
      map.setZoom(15)
      // Create a temporary marker
      createTempMarker(position)
    } else if (routeId) {
      // Display the route
      displayRoute(routeId)
    }
  }, [map, searchParams, createTempMarker, displayRoute])

  const showProductPin = useCallback((product: { id: string; title: string; lat: number; lng: number; expires_at: string }) => {
    const pin = {
      id: product.id,
      title: product.title,
      lat: Number(product.lat),
      lng: Number(product.lng),
      expires_at: product.expires_at,
    }
    if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) return
    recentProductPins.current = [pin, ...recentProductPins.current.filter((item) => item.id !== pin.id)].slice(0, 20)
    setProductPins((current) => [pin, ...current.filter((item) => item.id !== pin.id)])
    if (map) {
      map.panTo({ lat: pin.lat, lng: pin.lng })
      const zoom = map.getZoom?.() || 12
      if (zoom < 14) map.setZoom(14)
    }
  }, [map])

  const loadProducts = useCallback(async () => {
    if (!map) return
    const requestId = ++productLoadRequest.current
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    const response = await fetch("/api/products", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (requestId !== productLoadRequest.current) return
    if (!response.ok) return
    const products = await response.json()
    const fromApi = (Array.isArray(products) ? products : []).map((product) => ({
      id: String(product.id),
      title: String(product.title || "Product"),
      lat: Number(product.lat),
      lng: Number(product.lng),
      expires_at: String(product.expires_at),
    })).filter((product) => Number.isFinite(product.lat) && Number.isFinite(product.lng))
    const seen = new Set(fromApi.map((product) => product.id))
    const extras = recentProductPins.current.filter((product) => !seen.has(product.id) && new Date(product.expires_at).getTime() > Date.now())
    setProductPins([...extras, ...fromApi])
  }, [map])

  useEffect(() => {
    loadProducts()
  }, [loadProducts, user])

  useEffect(() => {
    if (map) loadLocations()
  }, [map, user, loadLocations])

  // Debug effect to monitor markers state
  useEffect(() => {
    console.log("Current markers:", markers)
  }, [markers])
  
  // Debug dialog state
  useEffect(() => {
    console.log("=== Dialog State Changed ===")
    console.log("Dialog open state:", isSaveDialogOpen);
    console.log("Selected location:", selectedLocation);
    console.log("Location name:", locationName);
    console.log("Search marker position:", searchMarkerPosition);
    console.log("=========================")
  }, [isSaveDialogOpen, selectedLocation, locationName, searchMarkerPosition])

  const saveLocationFromCoordinates = async (locationData: {
    lat: number
    lng: number
    name: string
    isPublic: boolean
    url?: string
  }) => {
    if (!user) return

    try {
      // Validate URL if provided
      let validatedUrl = locationData.url ? locationData.url.trim() : null
      if (validatedUrl) {
        if (!validatedUrl.startsWith('http') && !validatedUrl.startsWith('/')) {
          validatedUrl = 'https://' + validatedUrl
        }
      }
      
      // Save to Supabase — use 'visibility' column (map uses visibility enum)
      const { data, error } = await supabase
        .from("locations")
        .insert([
          {
            user_id: user.id,
            name: locationData.name,
            lat: locationData.lat,
            lng: locationData.lng,
            visibility: locationData.isPublic ? "public" : "private",
            url: validatedUrl || null, // Ensure null instead of empty string
          },
        ])
        .select(`
          *,
          users (
            id,
            name,
            avatar_url
          )
        `)

      if (error) throw error

      const newLocation = data[0]

      // Update local state
      setMarkers((prev) => [...prev, newLocation])

      // Center map on the new location
      if (map) {
        map.panTo({ lat: locationData.lat, lng: locationData.lng })
        map.setZoom(15)
      }

      toast({
        title: "Location saved",
        description: `${newLocation.name} has been saved ${locationData.isPublic ? "publicly" : "privately"}`,
      })
    } catch (error: any) {
      toast({
        title: "Error saving location",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  // Calculate and render route
  const calculateRoute = useCallback(
    (from: { lat: number; lng: number }, to: { lat: number; lng: number }, mode: typeof travelMode, silent = false) => {
      if (!directionsServiceRef.current || !directionsRendererRef.current || !map) return

      directionsServiceRef.current.route(
        {
          origin: from,
          destination: to,
          travelMode: window.google.maps.TravelMode[mode],
          provideRouteAlternatives: false,
        },
        (result: any, status: any) => {
          if (status === window.google.maps.DirectionsStatus.OK) {
            directionsRendererRef.current!.setDirections(result)
            
            const route = result.routes[0]
            if (route) {
              const leg = route.legs[0]
              setRouteInfo({
                distanceText: leg.distance.text,
                durationText: leg.duration.text,
              })
            }
          } else if (!silent) {
            toast({
              title: "Route calculation failed",
              description: `Status: ${status}`,
              variant: "destructive",
            })
          }
          // Keep last result for saving if available
          if (result) {
            lastDirectionsResultRef.current = result
          }
        },
      )
    },
    [map, toast]
  )

  const startNavigation = useCallback(() => {
    if (!origin) {
      toast({ title: "Origin missing", description: "Enable live location first.", variant: "destructive" })
      return
    }
    if (!destination) {
      toast({ title: "Destination missing", description: "Search and select a destination.", variant: "destructive" })
      return
    }
    setIsNavigating(true)
    calculateRoute(origin, destination, travelMode)
  }, [origin, destination, travelMode, calculateRoute, toast])

  const stopNavigation = useCallback(() => {
    setIsNavigating(false)
    setRouteInfo(null)
    if (directionsRendererRef.current) {
      directionsRendererRef.current.setDirections({ routes: [] })
    }
  }, [])

  // Handle search input changes for Google Places autocomplete
  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value)
    if (!value.trim() || !autocompleteService.current) {
      setSuggestions([])
      return
    }

    // Add a small delay to avoid too many API calls (debouncing)
    const timeoutId = window.setTimeout(() => {
      const request = {
        input: value,
        types: ["geocode", "establishment"],
        componentRestrictions: undefined, // No country restriction
      }
      autocompleteService.current!.getPlacePredictions(request, (predictions: any, status: any) => {
        if (status === window.google.maps.places.PlacesServiceStatus.OK) {
          setSuggestions(predictions || [])
        } else {
          console.warn("Autocomplete predictions failed:", status)
          setSuggestions([])
        }
      })
    }, 300)

    // Cleanup timeout on unmount or value change
    return () => clearTimeout(timeoutId)
  }, [autocompleteService])

  // Handle place selection from autocomplete suggestions
  const handlePlaceSelect = useCallback(async (prediction: any) => {
    if (!placesService.current || !map) return

    const request = {
      placeId: prediction.place_id,
      fields: ["geometry", "name", "formatted_address"],
    }

    placesService.current.getDetails(request, (place: any, status: any) => {
      if (window.google && status === window.google.maps.places.PlacesServiceStatus.OK && place?.geometry?.location) {
        const position = {
          lat: place.geometry.location.lat(),
          lng: place.geometry.location.lng(),
        }

        // Center map on selected place
        map.panTo(position)
        map.setZoom(15)

        // Set as destination for navigation
        setDestination(position)

        // Create temporary marker
        setSearchMarkerPosition(position)

        // Clear search input and suggestions
        setSearchInput(place.name || "")
        setSuggestions([])

        // Show toast with place info
        toast({
          title: place.name || "Location selected",
          description: place.formatted_address || "Ready for navigation",
        })
      } else {
        toast({
          title: "Place details failed",
          description: `Status: ${status}`,
          variant: "destructive",
        })
      }
    })
  }, [placesService, map, toast, isAuthenticated])

  // Handle live location updates from browser geolocation
  const handleLocationUpdate = useCallback(
    (position: { lat: number; lng: number }) => {
      setOrigin(position)

      // If the save dialog is open, keep its coordinates in sync with live location updates
      if (isSaveDialogOpen) {
        setSelectedLocation({ lat: position.lat, lng: position.lng })
        setSearchMarkerPosition(position)
        if (map) {
          map.panTo(position)
          map.setZoom(15)
        }
      }

      // If navigating, recalculate route with updated position (silent to avoid toast spam)
      if (isNavigating && destination) {
        if (calculateRoute) {
          calculateRoute(position, destination, travelMode, true)
        }
      }
    },
    [isSaveDialogOpen, map, isNavigating, destination, travelMode, calculateRoute]
  )

  useEffect(() => {
    if (!user) {
      setCollections([])
      setActiveCollectionId(null)
      return
    }
    let cancelled = false
    api("/api/bookmarks")
      .then((data) => {
        if (!cancelled) {
          setBookmarkNotice("")
          setCollections(Array.isArray(data.collections) ? data.collections : [])
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCollections([])
          setBookmarkNotice(err instanceof Error ? err.message : "Bookmarks could not be loaded.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [user])

  useEffect(() => {
    if (!map || !activeCollectionId || !window.google?.maps) return
    const ids = new Set(collections.find((collection) => collection.id === activeCollectionId)?.locationIds || [])
    const points = markers.filter((location) => ids.has(location.id))
    if (points.length === 0) return
    if (points.length === 1) {
      map.panTo({ lat: points[0].lat, lng: points[0].lng })
      map.setZoom(14)
      return
    }
    const bounds = new window.google.maps.LatLngBounds()
    points.forEach((point) => bounds.extend({ lat: point.lat, lng: point.lng }))
    map.fitBounds(bounds, 80)
  }, [activeCollectionId])

  const createCollection = async (name: string) => {
    const data = await api("/api/bookmarks", { method: "POST", body: JSON.stringify({ name }) })
    setCollections((current) => [...current, data.collection])
  }

  const deleteCollection = async (id: string) => {
    await api(`/api/bookmarks/${id}`, { method: "DELETE" })
    setCollections((current) => current.filter((collection) => collection.id !== id))
    setActiveCollectionId((current) => (current === id ? null : current))
  }

  const toggleBookmark = async (collectionId: string, locationId: string, saved: boolean) => {
    if (saved) {
      await api(`/api/bookmarks/${collectionId}/places/${locationId}`, { method: "DELETE" })
      setCollections((current) => current.map((collection) => collection.id === collectionId
        ? { ...collection, locationIds: collection.locationIds.filter((id) => id !== locationId) }
        : collection))
      return
    }
    await api(`/api/bookmarks/${collectionId}/places`, { method: "POST", body: JSON.stringify({ locationId }) })
    setCollections((current) => current.map((collection) => collection.id === collectionId
      ? { ...collection, locationIds: collection.locationIds.includes(locationId) ? collection.locationIds : [...collection.locationIds, locationId] }
      : collection))
  }

  const showCollection = (id: string | null) => {
    setActiveCollectionId(id)
    if (!id || isLoading) return
    const collection = collections.find((item) => item.id === id)
    const saved = new Set(collection?.locationIds || [])
    if (markers.some((location) => saved.has(location.id))) return
    toast({
      title: collection ? `${collection.name} is empty` : "No places saved",
      description: "Open a place and choose Save to add it.",
    })
  }

  const handleContainerClick = useCallback((e: React.MouseEvent) => {
    // Only clear suggestions when clicking outside the search input area
    // Don't interfere with dialog interactions
    if (suggestions.length > 0) {
      setSuggestions([])
    }
  }, [suggestions.length])

  return (
    <div 
      className="h-full relative" 
      role="region" 
      aria-label="Map container" 
      aria-busy={isLoading}
    >
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100 z-10">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
            <p className="text-gray-600">Loading map...</p>
          </div>
        </div>
      )}
      {/* Google Places Search Bar */}
      <div className="absolute left-3 right-[5.25rem] top-3 z-20 sm:right-4">
        <div className="relative max-w-md sm:mx-auto">
          <div className="relative">
            <Input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search for places..."
              autoComplete="off"
              className="w-full pr-10 h-12 rounded-lg shadow-lg bg-white text-gray-900 placeholder:text-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-400"
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <svg
                className="w-5 h-5 text-gray-400 dark:text-neutral-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>
          {/* Search Suggestions Dropdown */}
          {suggestions.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-md shadow-lg z-50 max-h-60 overflow-auto">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.place_id}
                  onClick={() => handlePlaceSelect(suggestion)}
                  className="w-full border-b border-border px-4 py-3 text-left text-sm last:border-b-0 hover:bg-accent"
                >
                  <div className="font-medium">{suggestion.structured_formatting.main_text}</div>
                  <div className="text-xs text-muted-foreground">
                    {suggestion.structured_formatting.secondary_text}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Directions Controls */}
      <div className="absolute left-3 top-[4.5rem] z-30 max-w-[calc(100%-5.25rem)] sm:max-w-md">
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-white/95 p-2 shadow dark:bg-neutral-900/95">
          <select
            className="h-11 min-w-0 flex-1 rounded border bg-white px-2 text-base dark:bg-neutral-800 sm:h-9 sm:flex-none sm:text-sm"
            value={travelMode}
            onChange={(e) => setTravelMode(e.target.value as any)}
          >
            <option value="DRIVING">Driving</option>
            <option value="WALKING">Walking</option>
            <option value="BICYCLING">Bicycling</option>
            <option value="TRANSIT">Transit</option>
          </select>
          <button
            className="h-11 rounded bg-blue-600 px-3 text-sm text-white disabled:opacity-50"
            onClick={startNavigation}
            disabled={!origin || !destination}
          >
            Navigate
          </button>
          <button className="h-11 rounded bg-gray-200 px-3 text-sm dark:bg-neutral-700" onClick={stopNavigation}>
            Stop
          </button>
        </div>
      </div>

      <div className="absolute left-3 top-[9rem] z-30 w-[min(20rem,calc(100%-5.25rem))]">
        <MapPinFilter
          value={pinFilters}
          onChange={setPinFilters}
          counts={{
            locations: markers.filter((location) => location.visibility !== "followers" && location.visibility !== "private").length,
            followers: markers.filter((location) => location.visibility === "followers").length,
            privatePins: markers.filter((location) => location.visibility === "private").length,
            sellzone: productPins.filter((product) => new Date(product.expires_at).getTime() > Date.now() && sellAdInRegion(product.lat, product.lng, pinFilters.continent, pinFilters.country)).length,
          }}
        />
        {user ? (
          <BookmarkPanel
            collections={collections}
            activeId={activeCollectionId}
            onShow={showCollection}
            onCreate={createCollection}
            onDelete={deleteCollection}
            notice={bookmarkNotice}
          />
        ) : null}
      </div>

      {/* Route Info */}
      {routeInfo && (
        <div className="absolute bottom-3 left-1/2 z-30 w-[min(16rem,calc(100%-6rem))] -translate-x-1/2">
          <div className="bg-white/95 dark:bg-neutral-900/95 rounded-lg shadow p-3 text-sm">
            <div className="font-medium">Route</div>
            <div className="text-gray-700 dark:text-neutral-300">Distance: {routeInfo.distanceText}</div>
            <div className="text-gray-700 dark:text-neutral-300">ETA: {routeInfo.durationText}</div>
          </div>
        </div>
      )}

      {/* Location Control Button + Add Location button (top-right cluster) */}
      <div
        className="absolute right-3 top-3 z-30 flex flex-col items-end gap-3 pr-[env(safe-area-inset-right)]"
      >
        <div className="pointer-events-auto">
          <LocationControl onToggle={setIsLocationEnabled} />
        </div>
        
        {/* Search Users Button */}
        <div className="pointer-events-auto">
          <button
            aria-label="Search users"
            onClick={() => setIsSearchDialogOpen(true)}
            className="
              h-12 w-12 rounded-full shadow-lg
              bg-white dark:bg-neutral-800 text-primary
              hover:bg-gray-100 dark:hover:bg-neutral-700
              flex items-center justify-center
              border border-border
              transition-colors
            "
            title="Search users"
          >
            <Users className="h-5 w-5" />
          </button>
        </div>

        {/* Moved Add (+) next to My Location (stacked with small gap) */}
        {isAuthenticated && (
        <div className="pointer-events-auto">
          <button
            aria-label="Add a location or product"
            onClick={() => setIsUnifiedDialogOpen(true)}
            className="
              h-12 w-12 rounded-full shadow-lg
              bg-primary text-primary-foreground
              hover:bg-primary/90
              flex items-center justify-center text-2xl leading-none
              border border-border
              transition-colors
            "
            style={{ lineHeight: 0 }}
            title="Add a location or product"
          >
            <span className="select-none" aria-hidden="true">
              +
            </span>
          </button>
        </div>
        )}
        
        {/* My Bids Button */}
        {isAuthenticated && (
        <div className="pointer-events-auto">
          <button
            aria-label="View my bids"
            onClick={() => setShowMyBidsPanel(!showMyBidsPanel)}
            className="
              h-12 w-12 rounded-full shadow-lg
              bg-green-600 text-white
              hover:bg-green-700
              flex items-center justify-center
              border border-border
              transition-colors
            "
            title="My Bids"
          >
            <DollarSign className="h-5 w-5" />
          </button>
        </div>
        )}
      </div>

      <div ref={mapRef} className="w-full h-full" />

      {/* Live Location Component */}
      <LiveLocation
        map={map}
        isEnabled={isLocationEnabled}
        onLocationUpdate={handleLocationUpdate}
      />

      {/* Render saved location markers using SavedLocationMarker */}
      {productPins.filter((product) => !activeCollectionId && pinFilters.sellzone && new Date(product.expires_at).getTime() > Date.now() && sellAdInRegion(product.lat, product.lng, pinFilters.continent, pinFilters.country)).map((product) => (
        <ProductMarker
          key={product.id}
          map={map}
          position={{ lat: product.lat, lng: product.lng }}
          title={product.title}
          expiresAt={product.expires_at}
          onClick={() => router.push(`/sellzone/${product.id}`)}
          zIndex={1000}
        />
      ))}

      {markers.filter((location) => {
        if (activeCollectionId) {
          const saved = collections.find((collection) => collection.id === activeCollectionId)?.locationIds || []
          return saved.includes(location.id)
        }
        return location.visibility === "followers" ? pinFilters.followers : location.visibility === "private" ? pinFilters.privatePins : pinFilters.locations
      }).map((location) => (
        <SavedLocationMarker
          key={location.id}
          map={map}
          id={location.id}
          position={{ lat: location.lat, lng: location.lng }}
          title={location.name}
          visibility={location.visibility}
          acceptsBids={location.accepts_bids}
          onClick={() => {
            // Close all other info windows
            infoWindows.current.forEach((window) => window.close())

            // Create or get info window for this location
            let infoWindow = infoWindows.current.get(location.id)
            if (!infoWindow) {
              const hasLink = location.url && location.url.trim() !== ""
              const canBid = location.visibility === 'public' && location.accepts_bids && location.user_id !== user?.id
              const canMessage = location.user_id !== user?.id
              const isOwner = location.user_id === user?.id
              const isOwnerWithBids = isOwner && location.accepts_bids
              const sharedOnly = location.visibility === "private" && !isOwner
              let linkElement = ""
              
              if (hasLink) {
                const url = location.url!
                const isInternal = url.startsWith('/')
                const displayText = isInternal ? 'View Details' : 'Visit Link'
                const linkTarget = isInternal ? '' : 'target="_blank" rel="noopener noreferrer"'
                
                // Enhanced link display with description
                const urlDisplay = isInternal 
                  ? url 
                  : url.replace(/^https?:\/\//, '').replace(/\/$/, '')
                
                linkElement = `
                  <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
                    <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="color: #3b82f6;">
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      <span style="font-weight: 500; color: #374151; font-size: 0.875rem;">${displayText}</span>
                    </div>
                    <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px;">
                      ${isInternal ? 'Internal page' : 'External website'}
                    </div>
                    <a href="${url}" ${linkTarget} 
                       style="display: inline-block; color: #3b82f6; text-decoration: underline; font-size: 0.875rem; font-weight: 500; word-break: break-all; max-width: 100%; overflow: hidden; text-overflow: ellipsis;"
                       onclick="if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage('navigate:${url}'); return false;}">
                      ${urlDisplay}
                    </a>
                  </div>
                `
              }
              
              infoWindow = new window.google.maps.InfoWindow({
                content: `
                  <div style="min-width: 280px; max-width: 300px; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.4;">
                    <div style="font-weight: 600; font-size: 1.125rem; margin-bottom: 8px; color: #1f2937;">
                      ${location.name}
                    </div>
                    <div style="color: #6b7280; font-size: 0.875rem; margin-bottom: 12px; font-family: monospace;">
                      ${formatLocation(location.lat, location.lng)}
                    </div>
                    
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px; padding: 8px; background-color: #f9fafb; border-radius: 6px;">
                      <div style="width: 10px; height: 10px; border-radius: 50%; background-color: ${
                        location.visibility === 'public' ? '#22c55e' : location.visibility === 'followers' ? '#f59e0b' : '#64748b'
                      }; flex-shrink: 0;"></div>
                      <div>
                        <div style="font-size: 0.875rem; color: #374151; font-weight: 500;">
                          ${location.visibility === 'public' ? 'Public' : location.visibility === 'followers' ? 'Followers Only' : sharedOnly ? 'Shared with you' : 'Private'}
                        </div>
                        <div style="font-size: 0.75rem; color: #6b7280;">
                          ${location.visibility === 'public' ? 'Visible to everyone' : 
                            location.visibility === 'followers' ? 'Visible to your followers' : sharedOnly ? 'Only you and the owner can see this place' : 'Only visible to you'}
                        </div>
                      </div>
                    </div>
                    
                    ${linkElement}

                    <div id="place-notes-${location.id}" style="margin-top: 8px; font-size: 0.75rem; color: #4b5563;"></div>
                    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px;">
                      ${previewIcon(`share-location-${location.id}`, "Share", PREVIEW_ICONS.share)}
                      ${previewIcon(`save-location-${location.id}`, "Save", PREVIEW_ICONS.save, true)}
                      ${isOwner ? previewIcon(`edit-location-${location.id}`, "Who can see this", PREVIEW_ICONS.edit) : ""}
                      ${canBid ? previewIcon(`bid-button-${location.id}`, "Place a bid", PREVIEW_ICONS.bid) : ""}
                      ${canMessage ? previewIcon(`message-button-${location.id}`, "Message", PREVIEW_ICONS.message) : ""}
                      ${isOwnerWithBids ? previewIcon(`view-bids-button-${location.id}`, "View bids", PREVIEW_ICONS.bids) : ""}
                      ${location.user_id !== user?.id ? previewIcon(`report-location-${location.id}`, "Report", PREVIEW_ICONS.report) : ""}
                      ${previewIcon(`comments-location-${location.id}`, "Comments", PREVIEW_ICONS.comments)}
                    </div>
                    
                    ${location.users && location.user_id !== user?.id ? `
                      <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 0.875rem; color: #6b7280; display: flex; align-items: center; gap: 8px;">
                        <div style="width: 24px; height: 24px; border-radius: 50%; background-image: url('${location.users?.avatar_url || ''}'); background-size: cover; background-color: #e5e7eb;"></div>
                        <div>
                          <div style="font-weight: 500; color: #374151;">Shared by ${location.users.name}</div>
                          <div style="font-size: 0.75rem;">${location.visibility === 'public' ? 'Public location' : 'Shared with followers'}</div>
                        </div>
                      </div>
                    ` : ''}
                  </div>
                `,
              })
              infoWindows.current.set(location.id, infoWindow)
              
              if (isOwner) {
                window.google.maps.event.addListener(infoWindow, 'domready', () => {
                  const editButton = document.getElementById(`edit-location-${location.id}`)
                  if (editButton) {
                    editButton.addEventListener('click', () => {
                      setEditingMapLocation(location)
                    })
                  }
                })
              }

              // Add event listener for bid button if it exists
              if (canBid) {
                window.google.maps.event.addListener(infoWindow, 'domready', () => {
                  const bidButton = document.getElementById(`bid-button-${location.id}`)
                  if (bidButton) {
                    bidButton.addEventListener('click', () => {
                      setSelectedLocationForBid(location)
                      setIsBidDialogOpen(true)
                    })
                  }
                })
              }
              
              // Add event listener for view bids button if it exists
              if (isOwnerWithBids) {
                window.google.maps.event.addListener(infoWindow, 'domready', () => {
                  const viewBidsButton = document.getElementById(`view-bids-button-${location.id}`)
                  if (viewBidsButton) {
                    viewBidsButton.addEventListener('click', () => {
                      setSelectedLocationForBidsPanel(location)
                      setShowBidsPanel(true)
                    })
                  }
                })
              }

              window.google.maps.event.addListener(infoWindow, 'domready', () => {
                api("/api/views", { method: "POST", body: JSON.stringify({ targetType: "location", targetId: location.id }) }).catch(() => null)
                const notes = document.getElementById(`place-notes-${location.id}`)
                if (notes) {
                  Promise.all([
                    api(`/api/comments?targetType=location&targetId=${location.id}`).catch(() => ({ comments: [] })),
                    api(`/api/locations/${location.id}/review`).catch(() => ({ average: 0, count: 0, reviews: [] })),
                  ]).then(([commentData, reviewData]) => {
                    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => (
                      char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : char === '"' ? "&quot;" : "&#39;"
                    ))
                    const reviewLine = reviewData.count ? `${Number(reviewData.average).toFixed(1)} from ${reviewData.count} reviews` : ""
                    const lines = (commentData.comments || []).slice(0, 3).map((item: { author?: { name?: string | null }; body: string }) => {
                      const name = escapeHtml(item.author?.name || "Member")
                      return `<div style="margin-top:4px;"><strong>${name}</strong> ${escapeHtml(item.body)}</div>`
                    })
                    notes.innerHTML = [reviewLine, ...lines].filter(Boolean).join("")
                  })
                }
                const commentsButton = document.getElementById(`comments-location-${location.id}`)
                if (commentsButton) {
                  commentsButton.addEventListener("click", () => {
                    setResponsePlace({ id: location.id, name: location.name, ownerId: location.user_id })
                  })
                }
                const reportButton = document.getElementById(`report-location-${location.id}`)
                if (reportButton) {
                  reportButton.addEventListener('click', () => {
                    if (!user) {
                      toast({ title: "Sign in to report this place", description: "Reports go to an administrator." })
                      return
                    }
                    setReportTarget({ type: "location", id: location.id, title: location.name })
                  })
                }
                const saveButton = document.getElementById(`save-location-${location.id}`)
                if (saveButton) {
                  saveButton.addEventListener('click', () => {
                    if (!user) {
                      toast({
                        title: "Sign in to save this place",
                        description: "Collections stay private to you.",
                      })
                      return
                    }
                    setBookmarkLocation(location)
                  })
                }
                const shareButton = document.getElementById(`share-location-${location.id}`)
                if (shareButton) {
                  shareButton.addEventListener('click', () => {
                    const url = `${window.location.origin}/map?lat=${location.lat}&lng=${location.lng}`
                    sharePage({ title: location.name, text: location.name, url })
                      .then((result) => {
                        if (result === "copied") {
                          toast({ title: "Link copied", description: "Paste it into another app." })
                        }
                      })
                      .catch(() => {
                        toast({ title: "Could not share this place", description: "Try again.", variant: "destructive" })
                      })
                  })
                }
              })

              if (canMessage) {
                window.google.maps.event.addListener(infoWindow, 'domready', () => {
                  const messageButton = document.getElementById(`message-button-${location.id}`)
                  if (messageButton) {
                    messageButton.addEventListener('click', () => {
                      if (!user) {
                        toast({
                          title: "Sign in to send a message",
                          description: "Messages stay between you and the other person.",
                        })
                        return
                      }
                      api("/api/contacts", { method: "POST", body: JSON.stringify({ targetType: "location", targetId: location.id }) }).catch(() => null)
                      setChatPerson({
                        id: location.user_id,
                        name: location.users?.name || "Member",
                        avatar_url: location.users?.avatar_url || null,
                      })
                    })
                  }
                })
              }
            }
            
            if (map) {
              infoWindow.open(map)
              infoWindow.setPosition({ lat: location.lat, lng: location.lng })
            }
            
            // Also allow quick navigate by setting destination when clicking a saved marker
            setDestination({ lat: location.lat, lng: location.lng })
            createTempMarker({ lat: location.lat, lng: location.lng })
          }}
        />
      ))}

      {/* Removed bottom-right Add (+); moved to top-right cluster near My Location */}

      {/* Temporary search marker */}
      <SearchMarker map={map} position={searchMarkerPosition} options={searchMarkerOptions} />

      {/* Save Location Dialog */}
      <LocationDialog
        open={isSaveDialogOpen}
        locationName={locationName}
        locationUrl={locationUrl}
        visibility={visibility}
        setLocationName={setLocationName}
        setLocationUrl={setLocationUrl}
        setVisibility={setVisibility}
        // Show current candidate coordinates in the dialog for editing
        lat={(selectedLocation ?? destination ?? searchMarkerPosition ?? origin)?.lat ?? null}
        lng={(selectedLocation ?? destination ?? searchMarkerPosition ?? origin)?.lng ?? null}
        setLat={(v) => {
          if (v == null) return
          // Keep a controlled "selectedLocation" when user edits fields
          setSelectedLocation((prev) => {
            const base = prev ?? destination ?? searchMarkerPosition ?? origin
            return { lat: v, lng: base?.lng ?? 0 }
          })
          // Update the visible temporary marker and map viewport
          const baseLng = (selectedLocation ?? destination ?? searchMarkerPosition ?? origin)?.lng
          if (map && baseLng != null) {
            map.panTo({ lat: v, lng: baseLng })
            map.setZoom(15)
          }
          setSearchMarkerPosition((prev) => ({ lat: v, lng: prev?.lng ?? baseLng ?? 0 }))
        }}
        setLng={(v) => {
          if (v == null) return
          setSelectedLocation((prev) => {
            const base = prev ?? destination ?? searchMarkerPosition ?? origin
            return { lat: base?.lat ?? 0, lng: v }
          })
          const baseLat = (selectedLocation ?? destination ?? searchMarkerPosition ?? origin)?.lat
          if (map && baseLat != null) {
            map.panTo({ lat: baseLat, lng: v })
            map.setZoom(15)
          }
          setSearchMarkerPosition((prev) => ({ lat: prev?.lat ?? baseLat ?? 0, lng: v }))
        }}
        onProductPublished={(product) => {
          showProductPin(product)
          loadProducts()
        }}
        onCancel={() => {
          // Ensure dialog closes and inputs reset so it does not persist on page load
          setIsSaveDialogOpen(false)
          setSelectedLocation(null)
          setSearchMarkerPosition(null)
          setLocationName("")
          setLocationUrl("")
          setVisibility("private")
        }}
        onSave={async (validatedUrl: string | null, expiresAt?: string | null, selectedFollowers?: string[], acceptsBids?: boolean, category?: string, startsAt?: string) => {
          // No need to validate again since dialog already did it
          
          if (!user) {
            toast({ title: "Login required", description: "Please login to save.", variant: "destructive" })
            router.push("/login")
            return
          }
          
          // Prefer user-edited selectedLocation if present
          const candidate = selectedLocation ?? destination ?? searchMarkerPosition ?? origin
          if (!candidate || typeof candidate.lat !== "number" || typeof candidate.lng !== "number") {
            toast({
              title: "Invalid coordinates",
              description: "Please enter valid latitude and longitude.",
              variant: "destructive",
            })
            return
          }
          
          console.log("Saving location:", { 
            user_id: user.id, 
            name: locationName, 
            lat: candidate.lat, 
            lng: candidate.lng, 
            visibility,
            url: validatedUrl, // This will correctly pass null or the validated URL
            expires_at: expiresAt, // Pass expiration timestamp
            selectedFollowers // Pass selected followers
          })
          
          // Note: expires_at will be set automatically by the database trigger for public locations
          // The trigger sets it to 24 hours by default, which is handled in the migration
          
          try {
            // Use API endpoint to properly handle selective follower sharing
            const session = await supabase.auth.getSession()
            const token = session.data.session?.access_token

            if (!token) {
              throw new Error('Not authenticated')
            }

            const response = await fetch('/api/locations', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
              },
              body: JSON.stringify({
                name: locationName || "Saved location",
                lat: candidate.lat,
                lng: candidate.lng,
                visibility: visibility,
                url: validatedUrl,
                expires_at: expiresAt,
                selectedFollowers: selectedFollowers,
                accepts_bids: acceptsBids,
                category: category || "other",
                starts_at: startsAt,
              }),
            })

            if (!response.ok) {
              const error = await response.json().catch(() => ({}))
              const message = error.error || error.message || "Failed to save location"
              throw new Error(message === "Unauthorized" || message === "Invalid token" ? "Sign in to save this place." : message)
            }

            const newLocation = await response.json()
            
            if (newLocation) {
              setMarkers((prev) => [...prev, newLocation])
            }
            
            toast({
              title: "Location saved",
              description: `${locationName || "Saved location"} at ${formatLocation(candidate.lat, candidate.lng)} ${validatedUrl ? 'with link' : ''}`,
            })
            
            // Reset form
            console.log("Closing dialog after saving location");
            setIsSaveDialogOpen(false);
            setSelectedLocation(null);
            setSearchMarkerPosition(null);
            setLocationName("");
            setLocationUrl("")
          } catch (e: any) {
            console.error("Error saving location:", e)
            toast({ title: "Failed to save location", description: e.message, variant: "destructive" })
          }
        }}
      />

      <LocationEditDialog
        isOpen={Boolean(editingMapLocation)}
        location={editingMapLocation as any}
        onClose={() => setEditingMapLocation(null)}
        onSave={saveMapLocation}
      />

      {/* Search Users Dialog */}
      <Dialog open={isSearchDialogOpen} onOpenChange={setIsSearchDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Search Users</DialogTitle>
            <DialogDescription>
              Find other users to connect with and view their shared locations
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <UserSearchComponent onClose={() => setIsSearchDialogOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>

      {/* Unified Add Dialog */}
      <UnifiedAddDialog
        open={isUnifiedDialogOpen}
        onOpenChange={setIsUnifiedDialogOpen}
        initialLat={selectedLocation?.lat}
        initialLng={selectedLocation?.lng}
        onLocationSaved={() => loadLocations()}
        onRouteCreated={handleManualRouteCreated}
      />

      {/* Enhanced Route Save Dialog */}
      <RouteDialog
        open={isSaveRouteDialogOpen}
        routeName={routeName}
        routeDescription={routeDescription}
        routeUrl={routeUrl}
        visibility={routeVisibility}
        waypoints={routeWaypoints}
        distance={calculatedDistance}
        estimatedDuration={calculatedDuration}
        setRouteName={setRouteName}
        setRouteDescription={setRouteDescription}
        setRouteUrl={setRouteUrl}
        setVisibility={setRouteVisibility}
        onCancel={() => {
          setIsSaveRouteDialogOpen(false)
          setRouteName("")
          setRouteDescription("")
          setRouteUrl("")
          setRouteWaypoints([])
          setCalculatedDistance(undefined)
          setCalculatedDuration(undefined)
          if (routePolylineRef.current) {
            routePolylineRef.current.setMap(null)
          }
          if (directionsRendererRef.current) {
            directionsRendererRef.current.setDirections({ routes: [] })
          }
        }}
        onSave={async (validatedUrl: string | null, expiresAt?: string | null, selectedFollowers?: string[]) => {
          if (!user) {
            toast({ title: "Login required", variant: "destructive" })
            return
          }

          if (!routeName.trim()) {
            toast({ title: "Route name required", variant: "destructive" })
            return
          }

          if (routeWaypoints.length < 2) {
            toast({ title: "At least 2 waypoints required", variant: "destructive" })
            return
          }

          try {
            // Save route via API
            const response = await fetch("/api/routes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: routeName,
                description: routeDescription || null,
                url: validatedUrl,
                visibility: routeVisibility,
                expires_at: expiresAt,
                distance: calculatedDistance,
                estimated_duration: calculatedDuration,
                points: routeWaypoints,
                selectedFollowers: routeVisibility === 'followers' ? selectedFollowers : undefined
              }),
            })

            if (!response.ok) {
              const error = await response.json()
              throw new Error(error.message || "Failed to save route")
            }

            const savedRoute = await response.json()

            toast({
              title: "Route saved successfully",
              description: `"${routeName}" has been saved`,
            })

            // Reset form
            setIsSaveRouteDialogOpen(false)
            setRouteName("")
            setRouteDescription("")
            setRouteUrl("")
            setRouteWaypoints([])
            setCalculatedDistance(undefined)
            setCalculatedDuration(undefined)
            clearTemporaryMarkers()
            
            // Refresh routes list if panel is open
            if (showRoutesPanel) {
              // Trigger routes reload
              setIsRoutesLoading(true)
            }

          } catch (error: any) {
            console.error("Error saving route:", error)
            toast({
              title: "Failed to save route",
              description: error.message,
              variant: "destructive",
            })
          }
        }}
      />
      
      <ReportDialog target={reportTarget} onOpenChange={(open) => { if (!open) setReportTarget(null) }} />
      <Dialog open={Boolean(responsePlace)} onOpenChange={(open) => { if (!open) setResponsePlace(null) }}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{responsePlace?.name || "Place"}</DialogTitle>
          </DialogHeader>
          {responsePlace ? (
            <>
              {user?.id === responsePlace.ownerId ? <OwnerStats targetType="location" targetId={responsePlace.id} /> : null}
              {user?.id === responsePlace.ownerId ? (
                <Button type="button" variant="outline" size="sm" onClick={() => startBoost("location", responsePlace.id, "week").catch((err) => toast({ title: "Boost could not start", description: err instanceof Error ? err.message : "Try again.", variant: "destructive" }))}>Boost</Button>
              ) : null}
              <ResponsesPanel targetType="location" targetId={responsePlace.id} ownerId={responsePlace.ownerId} title={responsePlace.name} />
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <BookmarkDialog
        location={bookmarkLocation}
        collections={collections}
        onOpenChange={(open) => {
          if (!open) setBookmarkLocation(null)
        }}
        onToggle={toggleBookmark}
        onCreate={createCollection}
      />

      {/* Bid Dialog */}
      {selectedLocationForBid && (
        <BidDialog
          open={isBidDialogOpen}
          onOpenChange={(open) => {
            setIsBidDialogOpen(open)
            if (!open) {
              // Clear selected location when dialog closes
              setSelectedLocationForBid(null)
            }
          }}
          locationId={selectedLocationForBid.id}
          locationName={selectedLocationForBid.name}
          onMessageOwner={() => {
            const location = selectedLocationForBid
            setChatPerson({
              id: location.user_id,
              name: location.users?.name || "Member",
              avatar_url: location.users?.avatar_url || null,
            })
            setIsBidDialogOpen(false)
          }}
          onBidCreated={() => {
            toast({
              title: "Success",
              description: "Your bid has been submitted!",
            })
            setIsBidDialogOpen(false)
            setSelectedLocationForBid(null)
          }}
        />
      )}
      
      {/* My Bids Panel */}
      {showMyBidsPanel && (
        <div className="absolute top-1/2 left-1/2 z-40 max-h-[80vh] w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto">
          <div className="bg-background rounded-lg shadow-xl border border-border">
            <div className="p-4 border-b flex justify-end items-center">
              <button
                onClick={() => setShowMyBidsPanel(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            <MyBidsPanel />
          </div>
        </div>
      )}
      
      {/* Bids Panel for Location Owners */}
      {showBidsPanel && selectedLocationForBidsPanel && (
        <div className="absolute left-1/2 top-1/2 z-40 max-h-[80dvh] w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto">
          <div className="bg-background rounded-lg shadow-xl border border-border">
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="font-semibold text-lg">Bids Received</h3>
              <button
                onClick={() => {
                  setShowBidsPanel(false)
                  setSelectedLocationForBidsPanel(null)
                }}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            <BidsPanel 
              locationId={selectedLocationForBidsPanel.id}
              locationName={selectedLocationForBidsPanel.name}
              onMessage={(person) => {
                setShowBidsPanel(false)
                setSelectedLocationForBidsPanel(null)
                setChatPerson(person)
              }}
              onClose={() => {
                setShowBidsPanel(false)
                setSelectedLocationForBidsPanel(null)
              }}
            />
          </div>
        </div>
      )}

      <ChatSheet person={chatPerson} onOpenChange={(open) => { if (!open) setChatPerson(null) }} />
    </div>
  )
}
