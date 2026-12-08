import { Suspense } from "react"
import { MapContainer } from "@/components/mapscomponents/map-container"

import { MapSkeleton } from "@/components/mapscomponents/map-skeleton"

export default function MapsPage() {
  return (
    <main className="flex h-[calc(100dvh-4rem)] overflow-hidden overscroll-contain">
      <div className="relative h-full w-full">
        <div className="absolute top-4 left-4 right-20 z-10"></div>
        <Suspense fallback={<MapSkeleton />}>
          <MapContainer />
        </Suspense>
      </div>
    </main>
  )
}