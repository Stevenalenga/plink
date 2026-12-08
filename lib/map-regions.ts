import { MAP_COUNTRIES as countryList } from "./map-countries"

export type MapBox = { south: number; north: number; west: number; east: number }

export type MapCountry = {
  id: string
  name: string
  continent: string
  aliases?: string[]
  boxes: MapBox[]
}

export const MAP_CONTINENTS = [
  { id: "africa", name: "Africa" },
  { id: "europe", name: "Europe" },
  { id: "asia", name: "Asia" },
  { id: "north-america", name: "North America" },
  { id: "south-america", name: "South America" },
  { id: "oceania", name: "Oceania" },
] as const

export const MAP_COUNTRIES: MapCountry[] = countryList

const box = (south: number, west: number, north: number, east: number): MapBox => ({ south, west, north, east })

const CONTINENT_FALLBACK: Array<{ id: string; boxes: MapBox[] }> = [
  { id: "africa", boxes: [box(-35, -20, 37.5, 52)] },
  { id: "europe", boxes: [box(36, -25, 72, 40)] },
  { id: "asia", boxes: [box(-10, 40, 77, 180), box(-10, -180, 77, -169)] },
  { id: "north-america", boxes: [box(7, -170, 84, -50)] },
  { id: "south-america", boxes: [box(-56, -82, 13, -34)] },
  { id: "oceania", boxes: [box(-50, 110, 0, 180)] },
]

function boxArea(region: MapBox) {
  const width = region.west <= region.east ? region.east - region.west : 360 - region.west + region.east
  return Math.max(region.north - region.south, 0) * width
}

export function pointInBox(lat: number, lng: number, region: MapBox) {
  if (lat < region.south || lat > region.north) return false
  if (region.west <= region.east) return lng >= region.west && lng <= region.east
  return lng >= region.west || lng <= region.east
}

export function countryAt(lat: number, lng: number) {
  let match: MapCountry | null = null
  let area = Number.POSITIVE_INFINITY
  for (const country of MAP_COUNTRIES) {
    if (!country.boxes.some((region) => pointInBox(lat, lng, region))) continue
    const size = country.boxes.reduce((sum, region) => sum + boxArea(region), 0)
    if (size < area) {
      match = country
      area = size
    }
  }
  return match
}

export function continentAt(lat: number, lng: number) {
  const country = countryAt(lat, lng)
  if (country) return country.continent
  return CONTINENT_FALLBACK.find((continent) => continent.boxes.some((region) => pointInBox(lat, lng, region)))?.id || ""
}

export function sellAdInRegion(lat: number, lng: number, continentId: string, countryId: string) {
  if (!continentId && !countryId) return true
  if (countryId) return countryAt(lat, lng)?.id === countryId
  return continentAt(lat, lng) === continentId
}

function normalizeCountryQuery(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
}

export function searchCountries(query: string, continentId = "") {
  const needle = normalizeCountryQuery(query.trim())
  if (!needle) return []
  const matches = MAP_COUNTRIES.filter((country) => {
    if (continentId && country.continent !== continentId) return false
    return [country.name, ...(country.aliases || [])].some((label) => normalizeCountryQuery(label).includes(needle))
  })
  matches.sort((a, b) => {
    const aPrefix = normalizeCountryQuery(a.name).startsWith(needle) ? 0 : 1
    const bPrefix = normalizeCountryQuery(b.name).startsWith(needle) ? 0 : 1
    return aPrefix - bPrefix || a.name.localeCompare(b.name)
  })
  return matches.slice(0, 8)
}
