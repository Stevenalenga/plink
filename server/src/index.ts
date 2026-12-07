import { config } from 'dotenv'
import path from 'path'

config({ path: path.resolve(process.cwd(), '.env.local') })
config({ path: path.resolve(process.cwd(), '.env') })

const port = Number(process.env.API_PORT || 4000)

async function main() {
  const { serve } = await import('@hono/node-server')
  const { app } = await import('./app')

  serve({ fetch: app.fetch, port }, (info) => {
    console.log(`Plink API listening on http://localhost:${info.port}`)
    console.log('Next.js app/api routes use these same handlers on port 3000.')
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
