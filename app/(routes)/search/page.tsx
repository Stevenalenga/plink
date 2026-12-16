"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { api } from "@/lib/api"
import { categoryLabel } from "@/lib/categories"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Person = { id: string; name: string | null; avatar_url: string | null; bio?: string | null }
type Place = { id: string; name: string; lat: number; lng: number; category?: string; users?: { name?: string | null } | null }
type Ad = { id: string; title: string; description: string; price: number | null; currency: string; category?: string; users?: { name?: string | null } | null }

export default function SearchPage() {
  const [query, setQuery] = useState("")
  const [people, setPeople] = useState<Person[]>([])
  const [places, setPlaces] = useState<Place[]>([])
  const [ads, setAds] = useState<Ad[]>([])
  const [error, setError] = useState("")
  const [searched, setSearched] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    try {
      const data = await api(`/api/search?q=${encodeURIComponent(query.trim())}`)
      setPeople(data.people || [])
      setPlaces(data.places || [])
      setAds(data.ads || [])
      setSearched(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.")
    }
  }

  return (
    <div className="container max-w-3xl space-y-8 py-8">
      <div>
        <h1 className="text-2xl font-bold">Search</h1>
        <p className="text-muted-foreground">Find people, places, and ads you are allowed to see.</p>
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search" />
        <Button type="submit">Search</Button>
      </form>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {searched ? (
        <>
          <section className="space-y-2">
            <h2 className="font-semibold">People</h2>
            {people.length === 0 ? <p className="text-sm text-muted-foreground">No people.</p> : people.map((person) => (
              <Link key={person.id} href={`/users/${person.id}`} className="block rounded-md border px-3 py-2 text-sm hover:bg-muted">
                {person.name || "Member"}
              </Link>
            ))}
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Places</h2>
            {places.length === 0 ? <p className="text-sm text-muted-foreground">No places.</p> : places.map((place) => (
              <Link key={place.id} href={`/map?lat=${place.lat}&lng=${place.lng}`} className="block rounded-md border px-3 py-2 text-sm hover:bg-muted">
                {place.name} · {categoryLabel(place.category || "other")}
              </Link>
            ))}
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Ads</h2>
            {ads.length === 0 ? <p className="text-sm text-muted-foreground">No ads.</p> : ads.map((ad) => (
              <Link key={ad.id} href={`/sellzone/${ad.id}`} className="block rounded-md border px-3 py-2 text-sm hover:bg-muted">
                {ad.title} · {categoryLabel(ad.category || "other")}
              </Link>
            ))}
          </section>
        </>
      ) : null}
    </div>
  )
}
