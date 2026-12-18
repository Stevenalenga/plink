import { Suspense } from "react"
import { Header } from "@/components/header"
import { MapContainer } from "@/components/mapscomponents/map-container"
import { MapSkeleton } from "@/components/mapscomponents/map-skeleton"

export default function HomePage() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Header />
      <main className="relative min-h-0 flex-1 overflow-hidden overscroll-contain">
        <div className="absolute inset-0">
          <div className="absolute top-4 left-4 right-20 z-10"></div>
          <Suspense fallback={<MapSkeleton />}>
            <MapContainer />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
