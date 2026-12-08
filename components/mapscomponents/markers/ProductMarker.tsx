"use client"

import { useEffect, useRef } from "react"

type Props = {
  map: any | null
  position: { lat: number; lng: number }
  title: string
  expiresAt: string
  onClick?: () => void
  zIndex?: number
}

function pinColor(expiresAt: string) {
  const remaining = new Date(expiresAt).getTime() - Date.now()
  return remaining <= 24 * 60 * 60 * 1000 ? "#dc2626" : "#16a34a"
}

export default function ProductMarker({ map, position, title, expiresAt, onClick, zIndex = 1000 }: Props) {
  const markerRef = useRef<any | null>(null)
  const onClickRef = useRef(onClick)
  onClickRef.current = onClick

  useEffect(() => {
    if (!map || !(window as any).google?.maps?.Marker) return
    const lat = Number(position.lat)
    const lng = Number(position.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

    const icon = {
      path: (window as any).google.maps.SymbolPath.CIRCLE,
      fillColor: pinColor(expiresAt),
      fillOpacity: 1,
      strokeWeight: 2,
      strokeColor: "#ffffff",
      scale: 12,
    }

    const marker = new (window as any).google.maps.Marker({
      position: { lat, lng },
      map,
      title,
      icon,
      zIndex,
      animation: (window as any).google.maps.Animation?.DROP,
    })
    markerRef.current = marker
    const listener = marker.addListener("click", () => onClickRef.current?.())

    return () => {
      listener.remove()
      marker.setMap(null)
      markerRef.current = null
    }
  }, [map, position.lat, position.lng, title, expiresAt, zIndex])

  return null
}
