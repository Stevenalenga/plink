# Environment variables

Put these in `.env.local` at the project root. Next.js loads that file for `npm run dev`. The standalone API loads it when `npm run dev:api` or `npm run start:api` starts. `.env*` is gitignored.

## Required

| Variable | Used by | Description |
|---|---|---|
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Website | Google Maps JavaScript API key. Restrict it to your domains and to the Maps JavaScript and Places APIs. |
| `NEXT_PUBLIC_SUPABASE_URL` | Website and API | Supabase project URL, from Project Settings → API. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Website and API | Supabase anon key. It is public. Row-level security limits what it can do. |

## Optional

| Variable | Used by | Description |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Local docs and clients | Base URL of the Next.js app. Use `http://localhost:3000` in development. |
| `SUPABASE_SERVICE_ROLE_KEY` | API | Service role key for server-side admin queries. Leave it empty to use the anon key with the caller's token. Never expose this key to the browser. |
| `CRON_SECRET` | Cleanup route | Bearer token required by `/api/cleanup/expired-locations`. Set the same value in Vercel if cron is enabled. |
| `API_PORT` | Standalone API | Port for `npm run dev:api`. Defaults to `4000`. |

```bash
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_BASE_URL=http://localhost:3000

SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=
API_PORT=4000
```

The website reads the public keys through `app/env.ts`. The API reads `process.env` in `server/src/lib/supabase.ts` after dotenv loads `.env.local`. Restart both processes after changing the file.

See [Application](./application.md) and [API reference](./api-reference.md).
