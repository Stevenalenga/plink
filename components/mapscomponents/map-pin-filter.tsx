"use client"

import { useEffect, useState } from "react"
import { SlidersHorizontal, X } from "lucide-react"
import { MAP_CONTINENTS, MAP_COUNTRIES, searchCountries } from "@/lib/map-regions"

export type MapPinFilters = {
  locations: boolean
  sellzone: boolean
  followers: boolean
  privatePins: boolean
  continent: string
  country: string
}

export const defaultMapPinFilters: MapPinFilters = {
  locations: true,
  sellzone: true,
  followers: true,
  privatePins: true,
  continent: "",
  country: "",
}

const LAYERS = [
  { key: "locations", label: "Locations" },
  { key: "sellzone", label: "Sellzone" },
  { key: "followers", label: "Followers" },
  { key: "privatePins", label: "Private" },
] as const

export function MapPinFilter({
  value,
  onChange,
  counts,
}: {
  value: MapPinFilters
  onChange: (next: MapPinFilters) => void
  counts: { locations: number; sellzone: number; followers: number; privatePins: number }
}) {
  const [open, setOpen] = useState(false)
  const [countryDraft, setCountryDraft] = useState<string | null>(null)
  const selectedCountry = MAP_COUNTRIES.find((country) => country.id === value.country)
  const countryText = countryDraft ?? selectedCountry?.name ?? ""
  const countryMatches = countryDraft !== null && countryDraft.trim() && countryDraft.trim() !== (selectedCountry?.name ?? "")
    ? searchCountries(countryDraft, value.continent)
    : []
  const active = !value.locations || !value.sellzone || !value.followers || !value.privatePins || Boolean(value.continent || value.country)
  const summary = [
    value.locations ? "" : "locations off",
    value.sellzone ? "" : "ads off",
    value.followers ? "" : "followers off",
    value.privatePins ? "" : "private off",
    MAP_CONTINENTS.find((continent) => continent.id === value.continent)?.name || "",
    MAP_COUNTRIES.find((country) => country.id === value.country)?.name || "",
  ].filter(Boolean)

  const toggle = (key: (typeof LAYERS)[number]["key"]) => {
    onChange({ ...value, [key]: !value[key] })
  }

  const close = () => {
    setCountryDraft(null)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])

  return (
    <div className="pointer-events-auto w-[min(20rem,calc(100vw-2rem))]">
      <button
        type="button"
        onClick={() => open ? close() : setOpen(true)}
        className="flex items-center gap-2 rounded-full border border-border bg-white/95 px-3 py-2 text-sm font-medium shadow-lg dark:bg-neutral-900/95"
        aria-expanded={open}
      >
        <SlidersHorizontal className="h-4 w-4" />
        {active ? "Filtered" : "Filter pins"}
      </button>
      {open ? (
        <div className="mt-2 flex max-h-[min(18rem,calc(100dvh-14rem))] flex-col overflow-hidden rounded-xl border border-border bg-white/95 shadow-lg dark:bg-neutral-900/95">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-sm font-medium">Filter pins</p>
            <button
              type="button"
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close"
              onClick={close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-3 overflow-y-auto p-3">
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Show on the map</p>
            <div className="flex flex-wrap gap-2">
              {LAYERS.map((layer) => {
                const selected = value[layer.key]
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => toggle(layer.key)}
                    className={selected
                      ? "rounded-full bg-primary px-3 py-1 text-xs text-primary-foreground"
                      : "rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground"}
                    aria-pressed={selected}
                  >
                    {layer.label} {counts[layer.key]}
                  </button>
                )
              })}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Country and continent change sell ads only. Saved places stay where they are.</p>
          <label className="block space-y-1 text-xs font-medium text-muted-foreground">
            Continent
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground"
              value={value.continent}
              disabled={!value.sellzone}
              onChange={(event) => {
                setCountryDraft(null)
                onChange({ ...value, continent: event.target.value, country: "" })
              }}
            >
              <option value="">Anywhere</option>
              {MAP_CONTINENTS.map((continent) => (
                <option key={continent.id} value={continent.id}>{continent.name}</option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted-foreground" htmlFor="map-country-search">
              Country
            </label>
            <input
              id="map-country-search"
              type="text"
              className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground disabled:opacity-50"
              placeholder="Search a country"
              value={countryText}
              disabled={!value.sellzone}
              autoComplete="off"
              role="combobox"
              aria-expanded={countryMatches.length > 0}
              aria-controls="map-country-results"
              onFocus={() => setCountryDraft(selectedCountry?.name ?? "")}
              onBlur={() => window.setTimeout(() => setCountryDraft(null), 150)}
              onChange={(event) => {
                const next = event.target.value
                setCountryDraft(next)
                if (!next.trim() && value.country) onChange({ ...value, country: "" })
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && countryMatches[0]) {
                  event.preventDefault()
                  onChange({ ...value, country: countryMatches[0].id })
                  setCountryDraft(null)
                }
              }}
            />
            {countryDraft !== null && countryDraft.trim() && countryDraft.trim() !== (selectedCountry?.name ?? "") ? (
              <ul id="map-country-results" className="max-h-40 overflow-y-auto rounded-md border bg-background" role="listbox">
                {countryMatches.length > 0 ? countryMatches.map((country) => (
                  <li key={country.id}>
                    <button
                      type="button"
                      className="w-full px-2 py-1.5 text-left text-sm hover:bg-accent"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        onChange({ ...value, country: country.id })
                        setCountryDraft(null)
                      }}
                    >
                      {country.name}
                    </button>
                  </li>
                )) : (
                  <li className="px-2 py-1.5 text-sm text-muted-foreground">No countries match</li>
                )}
              </ul>
            ) : null}
          </div>
          {summary.length > 0 ? <p className="text-xs text-muted-foreground">{summary.join(" · ")}</p> : null}
          {active ? (
            <button
              type="button"
              className="text-xs font-medium text-primary"
              onClick={() => {
                setCountryDraft(null)
                onChange(defaultMapPinFilters)
              }}
            >
              Show everything
            </button>
          ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
