# Plink application

Plink is a location-sharing app. People save places and routes on a map, choose who can see them, follow other people, and place bids on public locations that accept offers. Public locations can expire and are removed by a cleanup job.

The interface is a Next.js app. The HTTP API lives in `server/` and can run on its own. The Next.js routes in `app/api` call those same handlers, so the website keeps using `/api` on port 3000.

## Run it locally

Requirements: Node.js 18+, a Supabase project, and a Google Maps JavaScript API key.

```bash
npm install
```

Copy the variables in [Environment variables](./environment-variables.md) into `.env.local`, then start the app:

```bash
npm run dev
```

Open http://localhost:3000.

To run the API as its own process:

```bash
npm run dev:api
```

That listens on http://localhost:4000 (`API_PORT`). `npm run start:api` runs the same server without file watching. The website does not need this process. It already serves `/api` through Next.js.

| Command | What it starts | URL |
|---|---|---|
| `npm run dev` | Website and `/api` | http://localhost:3000 |
| `npm run dev:api` | Standalone API | http://localhost:4000 |
| `npm run build` then `npm start` | Production website | http://localhost:3000 |
| `npm test` | Jest | — |

Apply `supabase/schema.sql` and the SQL files in `supabase/migrations` in the Supabase SQL editor before saving data.

## Pages

| Path | Purpose |
|---|---|
| `/` | Map. Search, drop pins, save locations and routes. |
| `/map` | Map view used from the main navigation. |
| `/explore` | Browse shared locations. |
| `/search` | Find people. |
| `/routes` | Saved routes. |
| `/profile` | The signed-in user's locations and profile. |
| `/users/[userId]` | Another person's shared locations. |
| `/followers` | People who follow the signed-in user. |
| `/following` | People the signed-in user follows. |
| `/login`, `/signup` | Email and password authentication. |
| `/forgot-password`, `/reset-password` | Password reset. |
| `/landing` | Marketing page. |

Sign-in, sign-up, and sign-out go through Supabase Auth in the browser. The session is kept by the Supabase client in `lib/supabase.ts`. Protected pages redirect to login when there is no session.

## What users can do

**Locations.** Save a name, coordinates, an optional link, and a visibility setting: `public`, `followers`, or `private`. Followers-only locations can be limited to selected followers. Public locations can accept bids and can carry an `expires_at` time.

**Routes.** Save a named path with at least two points, a description, distance, duration, the same visibility rules, and optional selected followers.

**Follows.** Follow or unfollow another user, and list followers or the people someone follows.

**Bids.** A signed-in user can bid on someone else's public location when that location accepts bids and has not expired. The bidder can edit or delete a pending bid. The location owner can accept or reject it. Bidder details stay hidden until the bid expires.

## How the pieces fit

```
Browser
  ├─ Supabase Auth and some direct table reads (lib/supabase.ts)
  ├─ Google Maps (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)
  └─ fetch /api/...  on the Next.js app (port 3000)
         │
         ▼
     app/api/**/route.ts          thin Next.js wrappers
         │
         ▼
     server/src/routes/*          shared handlers
         │
         ▼
     Supabase (Postgres + Auth)

server/src/index.ts               same handlers, port 4000
```

Handlers read `Authorization: Bearer <access token>` or the Supabase auth cookie on the incoming request. The standalone server also sends CORS headers so another origin can call it. The Next.js app is same-origin with the browser, so it does not need those headers.

## Project layout

```
app/                 Next.js pages, layouts, and /api wrappers
server/src/          API handlers and the standalone server
  index.ts           Loads .env.local and listens on API_PORT
  app.ts             Route table
  routes/            locations, saved routes, followers, bids, cleanup
  lib/               HTTP helpers, Supabase client, auth
components/          Map, profile, bids, followers, and UI components
lib/                 Browser Supabase client and shared helpers
hooks/               Auth and UI hooks
supabase/            Schema and SQL migrations
docs/                This documentation
```

Feature notes that go deeper than this guide are in the other files under `docs/`, including [authentication](./authentication.md), [database](./database.md), and [Google Maps](./google-maps.md).

The HTTP contract is in [API reference](./api-reference.md).
