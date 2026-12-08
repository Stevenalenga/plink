"use client"

import { useState } from "react"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export type SharedPerson = {
  id: string
  name: string | null
  avatar_url: string | null
}

export function PersonShareSearch({
  selected,
  onSelect,
}: {
  selected: SharedPerson | null
  onSelect: (person: SharedPerson | null) => void
}) {
  const { user } = useUser()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SharedPerson[]>([])
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState("")

  const search = async () => {
    const term = query.trim()
    if (!term) return
    setSearching(true)
    setMessage("")
    try {
      const { data, error } = await supabase
        .from("users")
        .select("id, name, avatar_url")
        .ilike("name", `%${term}%`)
        .limit(8)
      if (error) throw error
      const people = (data || []).filter((person) => person.id !== user?.id)
      setResults(people)
      if (people.length === 0) setMessage("No one with that name was found.")
    } catch (error) {
      setResults([])
      setMessage(error instanceof Error ? error.message : "Search failed")
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Search for one person. Only you and that person can see this place.
      </p>
      {selected ? (
        <div className="flex items-center justify-between gap-3 rounded-md border p-2">
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarImage src={selected.avatar_url || undefined} alt="" />
              <AvatarFallback>{(selected.name || "?").charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium">{selected.name || "Selected person"}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => onSelect(null)}>Remove</Button>
        </div>
      ) : null}
      <div className="flex gap-2">
        <Input
          value={query}
          placeholder="Search by name"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              search()
            }
          }}
        />
        <Button type="button" variant="outline" onClick={search} disabled={searching}>
          {searching ? "Searching..." : "Search"}
        </Button>
      </div>
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      <div className="space-y-1">
        {results.map((person) => (
          <button
            key={person.id}
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
            onClick={() => {
              onSelect(person)
              setResults([])
              setQuery("")
              setMessage("")
            }}
          >
            <Avatar className="h-8 w-8">
              <AvatarImage src={person.avatar_url || undefined} alt="" />
              <AvatarFallback>{(person.name || "?").charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span>{person.name || "Unnamed person"}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
