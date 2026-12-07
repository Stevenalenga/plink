"use client"

import { useEffect, useRef } from "react"

type Props = {
  map: any | null
  position: { lat: number; lng: number }
  title: string
  expiresAt: string
  onClick?: () => void
}

function pinColor(expiresAt: string) {
  const remaining = new Date(expiresAt).getTime() - Date.now()
  return remaining <= 24 * 60 * 60 * 1000 ? "#dc2626" : "#16a34a"
}

export default function ProductMarker({ map, position, title, expiresAt, onClick }: Props) {
  const markerRef = useRef<any | null>(null)

  useEffect(() => {
    if (!map || !(window as any).google) return

    const icon = {
      path: (window as any).google.maps.SymbolPath.CIRCLE,
      fillColor: pinColor(expiresAt),
      fillOpacity: 1,
      strokeWeight: 2,
      strokeColor: "#ffffff",
      scale: 9,
    }

    const marker = new (window as any).google.maps.Marker({
      position,
      map,
      title,
      icon,
    })
    markerRef.current = marker
    const listener = marker.addListener("click", () => onClick?.())

    return () => {
      listener.remove()
      marker.setMap(null)
      markerRef.current = null
    }
  }, [map, position.lat, position.lng, title, expiresAt, onClick])

  return null
}
