# API reference

Plink's HTTP API is implemented once, in `server/src/routes`. Two processes expose it:

| Process | Base URL | How to start |
|---|---|---|
| Next.js (`app/api`) | `http://localhost:3000` | `npm run dev` |
| Standalone server | `http://localhost:4000` | `npm run dev:api` |

Paths are the same on both. The standalone server also has `GET /health`. Change its port with `API_PORT`.

Request and response bodies are JSON. Errors look like `{ "error": "message" }` and use the status codes below.

## Authentication

Send the Supabase access token:

```http
Authorization: Bearer <access_token>
```

On the Next.js app, a Supabase auth cookie is also accepted when the bearer token is absent. The standalone server is meant to be called with the bearer token.

`GET /api/locations` and `GET /api/routes` allow anonymous calls. Those return public records only. An invalid bearer token is `401`, even on those reads.

There is no HTTP endpoint for sign-up or sign-in. Clients use Supabase Auth, then pass the access token to this API.

## Visibility

`public`, `followers`, and `private`.

- Anonymous callers see `public` only.
- The owner sees all of their own records.
- A follower sees the owner's `public` and `followers` records.
- Anyone else sees `public` only.
- A followers-only record that lists specific people is visible only to those people, plus the owner.

## Health

Standalone server only.

`GET /health`

```json
{ "ok": true, "service": "plink-api" }
```

## Locations

### List locations

`GET /api/locations`

`GET /api/locations?userId=<uuid>`

Authenticated. Optional `userId` limits the list to that person, then visibility rules apply. Omit `userId` to query without that filter.

Anonymous. Public locations only. `userId` is ignored.

`200` returns an array of locations, each including a nested `users` object (`id`, `name`, `avatar_url`).

### Create a location

`POST /api/locations` — authenticated.

```json
{
  "name": "Market Street cafe",
  "lat": -1.2921,
  "lng": 36.8219,
  "visibility": "private",
  "url": "https://example.com",
  "expires_at": "2026-12-08T09:00:00.000Z",
  "selectedFollowers": ["<user uuid>"],
  "accepts_bids": false
}
```

`name`, `lat`, and `lng` are required. `lat` and `lng` must be numbers. `visibility` defaults to `private`.

`selectedFollowers` is stored only when `visibility` is `followers`. `accepts_bids` is stored only when `visibility` is `public`.

`200` returns the created location. `400` for invalid data or visibility. `401` when the caller is not signed in.

### Update a location

`PATCH /api/locations/:id` — authenticated, owner only.

```json
{
  "name": "New name",
  "url": null,
  "visibility": "followers",
  "expires_at": null,
  "selectedFollowers": ["<user uuid>"]
}
```

Every field is optional. When `visibility` is `followers`, `selectedFollowers` replaces the current list. Any other `visibility` value clears that list.

`200` returns the updated location. `403` if the caller does not own it. `404` if it does not exist.

## Routes

A route is a named path made of ordered points.

### List routes

`GET /api/routes`

`GET /api/routes?userId=<uuid>`

`GET /api/routes?scope=public`

`GET /api/routes?scope=following`

Anonymous. Public routes only.

Authenticated, in this order:

- `userId` — that person's routes, filtered by visibility.
- `scope=public` — public routes.
- `scope=following` — `public` and `followers` routes from people the caller follows. An empty follow list returns `[]`.
- otherwise — the caller's own routes.

`200` returns routes with nested `users` and `route_points`. Points on an authenticated response are ordered by `order_index`.

### Create a route

`POST /api/routes` — authenticated.

```json
{
  "name": "Walk to the market",
  "description": "Morning loop",
  "visibility": "private",
  "url": null,
  "expires_at": null,
  "distance": 1200,
  "estimated_duration": 15,
  "points": [
    { "lat": -1.2921, "lng": 36.8219, "name": "Start" },
    { "lat": -1.2864, "lng": 36.8172, "name": "Market" }
  ],
  "selectedFollowers": []
}
```

`name` and at least two `points` are required. Each point needs `lat` and `lng`. `visibility` defaults to `private`.

`200` returns the route and its `route_points`. `400` for invalid data.

### Read one route

`GET /api/routes/:id`

Anonymous callers receive it only when it is public. Authenticated callers must be the owner, or pass the visibility rules. A hidden route returns `404`, not `403`.

`200` returns the route, its owner, and `route_points` sorted by `order_index`.

### Update a route

`PATCH /api/routes/:id` — authenticated, owner only.

Same fields as create. Send only the fields to change. When `points` is an array, existing points are replaced. `selectedFollowers` is replaced when `visibility` is `followers`.

`200` returns the route with its points. `403` for a non-owner. `404` when the route does not exist.

### Delete a route

`DELETE /api/routes/:id` — authenticated, owner only.

`200` returns `{ "success": true }`. Related points are removed by the database. `403` for a non-owner. `404` when the route does not exist.

## Followers

### List the caller's follows

`GET /api/followers?type=followers`

`GET /api/followers?type=following`

Authenticated. `type` is required.

- `followers` — people who follow the caller. Each row includes `follower_id` and a nested `users` object.
- `following` — people the caller follows. Each row includes `following_id` and a nested `users` object.

The nested user has `id`, `name`, `email`, and `avatar_url`.

`400` when `type` is missing or not one of those two values.

### Follow someone

`POST /api/followers` — authenticated.

```json
{ "followingId": "<user uuid>" }
```

`200` returns the new follow row. `400` if `followingId` is missing or is the caller's own id. `409` if that follow already exists.

### List another person's follows

`GET /api/followers/:userId?type=followers`

`GET /api/followers/:userId?type=following`

Authenticated. Same shape as the caller's list, for `:userId`. `400` for a bad `type`.

### Unfollow

`DELETE /api/followers/:userId` — authenticated.

Removes the caller's follow of `:userId`. `200` returns `{ "success": true }`.

## Bids

Creating a bid is limited to 5 requests per minute per user, in memory on that process. A restart clears the limit. The Next.js process and the standalone process keep separate counters.

### Create a bid

`POST /api/bids` — authenticated.

```json
{
  "location_id": "<location uuid>",
  "amount": 25,
  "message": "I can meet this afternoon"
}
```

`amount` must be a positive number. `message` is optional and at most 500 characters.

The location must exist, be public, accept bids, and not be expired. The caller cannot bid on their own location or add a second pending bid for the same location.

`201` returns the bid. `400` for validation failures. `404` when the location does not exist. `429` when the rate limit is exceeded.

### List the caller's bids

`GET /api/bids/my-bids`

`GET /api/bids/my-bids?status=pending`

Authenticated. `status` may be `pending`, `accepted`, `rejected`, or `expired`. Each bid includes a nested `location` and that location's owner.

`200` returns an array.

### List bids on a location

`GET /api/bids/location/:locationId`

`GET /api/bids/location/:locationId?status=pending`

Authenticated. The caller must own the location. Bids are ordered by amount descending, then oldest first.

Until `expires_at` has passed, the nested `bidder` is `{ "id", "name": "Anonymous Bidder", "avatar_url": null }`. After that, the real name, avatar, and email are returned.

`403` if the caller does not own the location. `404` if the location does not exist.

### Update a bid

`PATCH /api/bids/:bidId` — authenticated.

The bidder, while the bid is `pending` and not expired, may send:

```json
{ "amount": 30, "message": "Updated note" }
```

The location owner may send:

```json
{ "status": "accepted" }
```

`status` must be `accepted` or `rejected`, and the bid must not already be accepted or rejected.

`200` returns the updated bid. `400` for an invalid change. `403` if the caller is neither the bidder nor the owner. `404` if the bid does not exist.

### Delete a bid

`DELETE /api/bids/:bidId` — authenticated.

Only the bidder can delete, and only while the bid is `pending`. `200` returns `{ "success": true }`.

## Cleanup

`GET /api/cleanup/expired-locations`

`POST /api/cleanup/expired-locations`

When `CRON_SECRET` is set, send:

```http
Authorization: Bearer <CRON_SECRET>
```

Anything else is `401`. If `CRON_SECRET` is empty, the check is skipped.

`GET` returns counts:

```json
{
  "expiredLocations": 0,
  "activeLocationsWithExpiration": 3,
  "totalPublicLocations": 10,
  "checkedAt": "2026-12-07T10:00:00.000Z",
  "message": "0 location(s) eligible for deletion",
  "timestamp": "2026-12-07T10:00:00.000Z"
}
```

`POST` deletes locations whose `expires_at` is in the past, then runs Sellzone expiry. The response includes `sellzone` with `notified` and `emailed` counts. Email is sent only when `EMAIL_API_KEY` and `EMAIL_FROM` are both set. The response looks like:

```json
{
  "success": true,
  "deleted": 2,
  "sellzone": { "notified": 0, "emailed": 0 },
  "checkedAt": "2026-12-07T10:00:00.000Z",
  "message": "Deleted 2 expired locations",
  "timestamp": "2026-12-07T10:00:00.000Z"
}
```

Vercel cron in `vercel.json` calls this path on the Next.js app every hour. That deployment needs the same `CRON_SECRET`.

## Sellzone

Product ads replace the routes screens. Route endpoints above remain. Ads last 7 days. Public lists and the map omit expired ads. The owner, a bidder, or an offer sender can still open an expired ad and accept a pending response.

`GET /api/products` — public. Active ads the viewer may see.

`GET /api/products?scope=mine` — authenticated. The caller's ads, including expired ones.

`POST /api/products` — authenticated. Body: `title`, `description`, `lat`, `lng`, `visibility` (`public` or `followers`), `contact_links` (`[{ "label", "url" }]`), optional `price`, and `accepts_bids`, `accepts_buy`, `accepts_exchange`. `expires_at` is set 7 days ahead.

`GET /api/products/:id` — product, images, the viewer's own bids and offers, and arrangements they belong to. The owner sees every bid and offer.

`POST /api/products/:id/images` — authenticated owner, multipart field `file`. At most 5 images, 5MB each.

`DELETE /api/products/:id/images?imageId=` — authenticated owner.

`POST /api/products/:id/recreate` — authenticated owner. Copies the ad into a new 7-day listing.

`GET /api/products/extensions` — `{ "week": false, "month": false, "year": false }`. A period is true only when `PAYSTACK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and that period's price are set.

`POST /api/products/:id/extend` — authenticated owner. Body `{ "period": "week" | "month" | "year" }`. Returns Paystack `authorization_url`. `503` until payments are configured.

`POST /api/products/:id/bids` — `{ "amount", "message" }` while the ad is active and accepts bids.

`PATCH /api/products/:id/bids/:bidId` — owner. `{ "status": "accepted" | "rejected" }`. Accept opens an arrangement.

`POST /api/products/:id/offers` — `{ "type": "buy" | "exchange", "amount", "offered_item", "message" }`.

`PATCH /api/products/:id/offers/:offerId` — owner accept or reject. Accept opens an arrangement.

`GET /api/arrangements/:id` — the two participants. Includes messages.

`PATCH /api/arrangements/:id` — `{ "meetup_mode": "pinned" | "other", "note", "lat", "lng" }`.

`POST /api/arrangements/:id/messages` — `{ "body" }`.

`GET /api/notifications` — authenticated. `{ "notifications", "unread" }`.

`PATCH /api/notifications/:id` — marks one notification read.

`POST /api/paystack/webhook` — raw body signed with `x-paystack-signature` (HMAC SHA512 of the body using `PAYSTACK_SECRET_KEY`). `charge.success` extends the ad. Requires the service role key.

## Status codes

| Code | When |
|---|---|
| 200 | Read, update, or delete succeeded. Creating a location or route also returns 200. |
| 201 | A bid was created. |
| 400 | The body or query is invalid. |
| 401 | Missing or invalid credentials. |
| 403 | Signed in, but not allowed to change that record. |
| 404 | The record does not exist, or the caller is not allowed to see that route. |
| 409 | Already following that user. |
| 429 | Bid rate limit. |
| 500 | Unexpected server or database error. `{ "error": "<message>" }`. |

Unknown paths on the standalone server return `404` with `{ "error": "Not found" }`.
