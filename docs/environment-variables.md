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
| `PAYSTACK_SECRET_KEY` | Sellzone payments | Paystack secret key. Server only. |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Sellzone payments | Paystack public key. |
| `SELLZONE_CURRENCY` | Sellzone payments | Currency code sent to Paystack. Defaults to `KES`. |
| `SELLZONE_PRICE_WEEK` | Sellzone payments | Week extension price in the smallest currency unit. |
| `SELLZONE_PRICE_MONTH` | Sellzone payments | Month extension price in the smallest currency unit. |
| `SELLZONE_PRICE_YEAR` | Sellzone payments | Year extension price in the smallest currency unit. |
| `EMAIL_API_KEY` | Expiry email | Resend API key. Mail is skipped when this is empty. |
| `EMAIL_FROM` | Expiry email | From address for expiry mail. |

```bash
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_BASE_URL=http://localhost:3000

SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=
API_PORT=4000

PAYSTACK_SECRET_KEY=
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=
SELLZONE_CURRENCY=KES
SELLZONE_PRICE_WEEK=
SELLZONE_PRICE_MONTH=
SELLZONE_PRICE_YEAR=
EMAIL_API_KEY=
EMAIL_FROM=
```

The website reads the public keys through `app/env.ts`. The API reads `process.env` in `server/src/lib/supabase.ts` after dotenv loads `.env.local`. Restart both processes after changing the file.

See [Application](./application.md) and [API reference](./api-reference.md).
