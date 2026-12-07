import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { handleAdminUserDelete, handleAdminUserPatch, handleAdminUserRevoke, handleAdminUsersGet } from './routes/admin-users'
import { handleBidDelete, handleBidPatch, handleBidsPost, handleLocationBidsGet, handleMyBidsGet } from './routes/bids'
import { handleCleanupGet, handleCleanupPost } from './routes/cleanup'
import { handleFollowerUserDelete, handleFollowerUserGet, handleFollowersGet, handleFollowersPost } from './routes/followers'
import { handleLocationPatch, handleLocationsGet, handleLocationsPost } from './routes/locations'
import { handleRouteDelete, handleRouteGet, handleRoutePatch, handleRoutesGet, handleRoutesPost } from './routes/saved-routes'

export const app = new Hono()

app.use('*', cors({
  origin: '*',
  allowHeaders: ['Authorization', 'Content-Type'],
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
}))

app.get('/health', (c) => c.json({ ok: true, service: 'plink-api' }))

app.get('/api/admin/users', (c) => handleAdminUsersGet(c.req.raw))
app.patch('/api/admin/users/:id', (c) => handleAdminUserPatch(c.req.raw, c.req.param('id')))
app.delete('/api/admin/users/:id', (c) => handleAdminUserDelete(c.req.raw, c.req.param('id')))
app.post('/api/admin/users/:id/revoke', (c) => handleAdminUserRevoke(c.req.raw, c.req.param('id')))

app.get('/api/locations', (c) => handleLocationsGet(c.req.raw))
app.post('/api/locations', (c) => handleLocationsPost(c.req.raw))
app.patch('/api/locations/:id', (c) => handleLocationPatch(c.req.raw, c.req.param('id')))

app.get('/api/routes', (c) => handleRoutesGet(c.req.raw))
app.post('/api/routes', (c) => handleRoutesPost(c.req.raw))
app.get('/api/routes/:id', (c) => handleRouteGet(c.req.raw, c.req.param('id')))
app.patch('/api/routes/:id', (c) => handleRoutePatch(c.req.raw, c.req.param('id')))
app.delete('/api/routes/:id', (c) => handleRouteDelete(c.req.raw, c.req.param('id')))

app.get('/api/followers', (c) => handleFollowersGet(c.req.raw))
app.post('/api/followers', (c) => handleFollowersPost(c.req.raw))
app.get('/api/followers/:userId', (c) => handleFollowerUserGet(c.req.raw, c.req.param('userId')))
app.delete('/api/followers/:userId', (c) => handleFollowerUserDelete(c.req.raw, c.req.param('userId')))

app.post('/api/bids', (c) => handleBidsPost(c.req.raw))
app.get('/api/bids/my-bids', (c) => handleMyBidsGet(c.req.raw))
app.get('/api/bids/location/:locationId', (c) => handleLocationBidsGet(c.req.raw, c.req.param('locationId')))
app.patch('/api/bids/:bidId', (c) => handleBidPatch(c.req.raw, c.req.param('bidId')))
app.delete('/api/bids/:bidId', (c) => handleBidDelete(c.req.raw, c.req.param('bidId')))

app.get('/api/cleanup/expired-locations', (c) => handleCleanupGet(c.req.raw))
app.post('/api/cleanup/expired-locations', (c) => handleCleanupPost(c.req.raw))

app.notFound((c) => c.json({ error: 'Not found' }, 404))
