import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { handleAdminUserDelete, handleAdminUserPatch, handleAdminUserRevoke, handleAdminUserSuspend, handleAdminUsersGet } from './routes/admin-users'
import {
  handleAdminLocationDelete,
  handleAdminLocationPatch,
  handleAdminLocationsGet,
  handleAdminNoticesGet,
  handleAdminNoticesPost,
  handleAdminCommentDelete,
  handleAdminReportPatch,
  handleAdminReportsGet,
  handleAdminReviewDelete,
  handleAdminProductDelete,
  handleAdminProductsGet,
} from './routes/admin-manage'
import { handleNotificationDelete, handleNotificationPatch, handleNotificationsGet } from './routes/notifications'
import { handlePushTokenDelete, handlePushTokenPost } from './routes/push-tokens'
import { handlePaystackWebhook } from './routes/paystack'
import {
  handleArrangementGet,
  handleArrangementMessagePost,
  handleArrangementPatch,
  handleProductBidPatch,
  handleProductBidPost,
  handleProductOfferPatch,
  handleProductOfferPost,
} from './routes/product-offers'
import {
  handleProductDelete,
  handleProductExtend,
  handleProductExtensions,
  handleProductGet,
  handleProductImageDelete,
  handleProductImagePost,
  handleProductPatch,
  handleProductRecreate,
  handleProductsGet,
  handleProductsPost,
} from './routes/products'
import { handleBidDelete, handleBidPatch, handleBidsPost, handleLocationBidsGet, handleMyBidsGet } from './routes/bids'
import {
  handleConversationMessagesGet,
  handleConversationMessagesPost,
  handleConversationPatch,
  handleConversationsGet,
  handleConversationsMarkRead,
  handleConversationsPost,
} from './routes/conversations'
import { handleCleanupGet, handleCleanupPost } from './routes/cleanup'
import { handleFollowerUserDelete, handleFollowerUserGet, handleFollowersGet, handleFollowersPost } from './routes/followers'
import { handleCommentDelete, handleCommentsGet, handleCommentsPost, handleLocationReviewGet, handleLocationReviewPut } from './routes/comments'
import { handleLocationPatch, handleLocationsGet, handleLocationsPost } from './routes/locations'
import { handleRouteDelete, handleRouteGet, handleRoutePatch, handleRoutesGet, handleRoutesPost } from './routes/saved-routes'
import { handleBoostPost, handleContactPost, handleStatsGet, handleViewPost } from './routes/owner'
import { userFacingMessage } from '../../lib/error-manager'
import { recordError } from './lib/error-log'
import { handleAdminErrorsGet, handleErrorReport } from './routes/errors'
import { handleSearchGet } from './routes/search'
import { handleAvatarPost, handleProfileGet, handleProfilePatch, handleReceiptsGet, handleReceiptsPatch } from './routes/settings'
import { handleBlockDelete, handleBlockPost, handleMuteDelete, handleMutePost, handleReportPost, handleSafetyGet } from './routes/safety'
import {
  handleBookmarkDelete,
  handleBookmarkPlaceDelete,
  handleBookmarkPlacePost,
  handleBookmarksGet,
  handleBookmarksPost,
} from './routes/bookmarks'

export const app = new Hono()

app.use('*', cors({
  origin: '*',
  allowHeaders: ['Authorization', 'Content-Type'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}))

app.get('/health', (c) => c.json({ ok: true, service: 'plink-api' }))

app.post('/api/errors', (c) => handleErrorReport(c.req.raw))
app.get('/api/admin/errors', (c) => handleAdminErrorsGet(c.req.raw))

app.get('/api/admin/users', (c) => handleAdminUsersGet(c.req.raw))
app.patch('/api/admin/users/:id', (c) => handleAdminUserPatch(c.req.raw, c.req.param('id')))
app.delete('/api/admin/users/:id', (c) => handleAdminUserDelete(c.req.raw, c.req.param('id')))
app.post('/api/admin/users/:id/revoke', (c) => handleAdminUserRevoke(c.req.raw, c.req.param('id')))
app.post('/api/admin/users/:id/suspend', (c) => handleAdminUserSuspend(c.req.raw, c.req.param('id')))
app.get('/api/admin/locations', (c) => handleAdminLocationsGet(c.req.raw))
app.patch('/api/admin/locations/:id', (c) => handleAdminLocationPatch(c.req.raw, c.req.param('id')))
app.delete('/api/admin/locations/:id', (c) => handleAdminLocationDelete(c.req.raw, c.req.param('id')))
app.get('/api/admin/products', (c) => handleAdminProductsGet(c.req.raw))
app.delete('/api/admin/products/:id', (c) => handleAdminProductDelete(c.req.raw, c.req.param('id')))
app.get('/api/admin/notices', (c) => handleAdminNoticesGet(c.req.raw))
app.post('/api/admin/notices', (c) => handleAdminNoticesPost(c.req.raw))
app.get('/api/admin/reports', (c) => handleAdminReportsGet(c.req.raw))
app.patch('/api/admin/reports/:id', (c) => handleAdminReportPatch(c.req.raw, c.req.param('id')))
app.delete('/api/admin/comments/:id', (c) => handleAdminCommentDelete(c.req.raw, c.req.param('id')))
app.delete('/api/admin/reviews/:id', (c) => handleAdminReviewDelete(c.req.raw, c.req.param('id')))

app.get('/api/products', (c) => handleProductsGet(c.req.raw))
app.post('/api/products', (c) => handleProductsPost(c.req.raw))
app.get('/api/products/extensions', () => handleProductExtensions())
app.get('/api/products/:id', (c) => handleProductGet(c.req.raw, c.req.param('id')))
app.patch('/api/products/:id', (c) => handleProductPatch(c.req.raw, c.req.param('id')))
app.delete('/api/products/:id', (c) => handleProductDelete(c.req.raw, c.req.param('id')))
app.post('/api/products/:id/images', (c) => handleProductImagePost(c.req.raw, c.req.param('id')))
app.delete('/api/products/:id/images', (c) => handleProductImageDelete(c.req.raw, c.req.param('id')))
app.post('/api/products/:id/recreate', (c) => handleProductRecreate(c.req.raw, c.req.param('id')))
app.post('/api/products/:id/extend', (c) => handleProductExtend(c.req.raw, c.req.param('id')))
app.post('/api/products/:id/bids', (c) => handleProductBidPost(c.req.raw, c.req.param('id')))
app.patch('/api/products/:id/bids/:bidId', (c) => handleProductBidPatch(c.req.raw, c.req.param('id'), c.req.param('bidId')))
app.post('/api/products/:id/offers', (c) => handleProductOfferPost(c.req.raw, c.req.param('id')))
app.patch('/api/products/:id/offers/:offerId', (c) => handleProductOfferPatch(c.req.raw, c.req.param('id'), c.req.param('offerId')))

app.get('/api/arrangements/:id', (c) => handleArrangementGet(c.req.raw, c.req.param('id')))
app.patch('/api/arrangements/:id', (c) => handleArrangementPatch(c.req.raw, c.req.param('id')))
app.post('/api/arrangements/:id/messages', (c) => handleArrangementMessagePost(c.req.raw, c.req.param('id')))

app.get('/api/notifications', (c) => handleNotificationsGet(c.req.raw))
app.patch('/api/notifications', (c) => handleNotificationPatch(c.req.raw))
app.delete('/api/notifications', (c) => handleNotificationDelete(c.req.raw))
app.patch('/api/notifications/:id', (c) => handleNotificationPatch(c.req.raw, c.req.param('id')))
app.delete('/api/notifications/:id', (c) => handleNotificationDelete(c.req.raw, c.req.param('id')))
app.post('/api/push-tokens', (c) => handlePushTokenPost(c.req.raw))
app.delete('/api/push-tokens', (c) => handlePushTokenDelete(c.req.raw))
app.post('/api/paystack/webhook', async (c) => {
  const raw = await c.req.text()
  return handlePaystackWebhook(raw, c.req.header('x-paystack-signature') || null)
})

app.get('/api/locations', (c) => handleLocationsGet(c.req.raw))
app.post('/api/locations', (c) => handleLocationsPost(c.req.raw))
app.patch('/api/locations/:id', (c) => handleLocationPatch(c.req.raw, c.req.param('id')))
app.get('/api/locations/:id/review', (c) => handleLocationReviewGet(c.req.raw, c.req.param('id')))
app.put('/api/locations/:id/review', (c) => handleLocationReviewPut(c.req.raw, c.req.param('id')))

app.get('/api/comments', (c) => handleCommentsGet(c.req.raw))
app.post('/api/comments', (c) => handleCommentsPost(c.req.raw))
app.delete('/api/comments/:id', (c) => handleCommentDelete(c.req.raw, c.req.param('id')))

app.get('/api/routes', (c) => handleRoutesGet(c.req.raw))
app.post('/api/routes', (c) => handleRoutesPost(c.req.raw))
app.get('/api/routes/:id', (c) => handleRouteGet(c.req.raw, c.req.param('id')))
app.patch('/api/routes/:id', (c) => handleRoutePatch(c.req.raw, c.req.param('id')))
app.delete('/api/routes/:id', (c) => handleRouteDelete(c.req.raw, c.req.param('id')))

app.get('/api/followers', (c) => handleFollowersGet(c.req.raw))
app.post('/api/followers', (c) => handleFollowersPost(c.req.raw))
app.get('/api/followers/:userId', (c) => handleFollowerUserGet(c.req.raw, c.req.param('userId')))
app.delete('/api/followers/:userId', (c) => handleFollowerUserDelete(c.req.raw, c.req.param('userId')))

app.get('/api/bookmarks', (c) => handleBookmarksGet(c.req.raw))
app.post('/api/bookmarks', (c) => handleBookmarksPost(c.req.raw))
app.delete('/api/bookmarks/:id', (c) => handleBookmarkDelete(c.req.raw, c.req.param('id')))
app.post('/api/bookmarks/:id/places', (c) => handleBookmarkPlacePost(c.req.raw, c.req.param('id')))
app.delete('/api/bookmarks/:id/places/:locationId', (c) => handleBookmarkPlaceDelete(c.req.raw, c.req.param('id'), c.req.param('locationId')))

app.get('/api/safety', (c) => handleSafetyGet(c.req.raw))
app.post('/api/safety', (c) => handleReportPost(c.req.raw))
app.post('/api/safety/blocks/:userId', (c) => handleBlockPost(c.req.raw, c.req.param('userId')))
app.delete('/api/safety/blocks/:userId', (c) => handleBlockDelete(c.req.raw, c.req.param('userId')))
app.post('/api/safety/mutes/:userId', (c) => handleMutePost(c.req.raw, c.req.param('userId')))
app.delete('/api/safety/mutes/:userId', (c) => handleMuteDelete(c.req.raw, c.req.param('userId')))

app.get('/api/settings/receipts', (c) => handleReceiptsGet(c.req.raw))
app.patch('/api/settings/receipts', (c) => handleReceiptsPatch(c.req.raw))
app.get('/api/settings/profile', (c) => handleProfileGet(c.req.raw))
app.patch('/api/settings/profile', (c) => handleProfilePatch(c.req.raw))
app.post('/api/settings/avatar', (c) => handleAvatarPost(c.req.raw))

app.get('/api/search', (c) => handleSearchGet(c.req.raw))
app.post('/api/views', (c) => handleViewPost(c.req.raw))
app.post('/api/contacts', (c) => handleContactPost(c.req.raw))
app.get('/api/stats', (c) => handleStatsGet(c.req.raw))
app.post('/api/boost', (c) => handleBoostPost(c.req.raw))

app.get('/api/conversations', (c) => handleConversationsGet(c.req.raw))
app.post('/api/conversations', (c) => handleConversationsPost(c.req.raw))
app.patch('/api/conversations', (c) => handleConversationsMarkRead(c.req.raw))
app.patch('/api/conversations/:id', (c) => handleConversationPatch(c.req.raw, c.req.param('id')))
app.get('/api/conversations/:id/messages', (c) => handleConversationMessagesGet(c.req.raw, c.req.param('id')))
app.post('/api/conversations/:id/messages', (c) => handleConversationMessagesPost(c.req.raw, c.req.param('id')))

app.post('/api/bids', (c) => handleBidsPost(c.req.raw))
app.get('/api/bids/my-bids', (c) => handleMyBidsGet(c.req.raw))
app.get('/api/bids/location/:locationId', (c) => handleLocationBidsGet(c.req.raw, c.req.param('locationId')))
app.patch('/api/bids/:bidId', (c) => handleBidPatch(c.req.raw, c.req.param('bidId')))
app.delete('/api/bids/:bidId', (c) => handleBidDelete(c.req.raw, c.req.param('bidId')))

app.get('/api/cleanup/expired-locations', (c) => handleCleanupGet(c.req.raw))
app.post('/api/cleanup/expired-locations', (c) => handleCleanupPost(c.req.raw))

app.notFound((c) => c.json({ error: 'Not found' }, 404))

app.onError((err, c) => {
  const shown = userFacingMessage(err, 500)
  void recordError({
    source: 'server',
    message: shown,
    detail: err.stack || err.message,
    path: c.req.path,
    status: 500,
  })
  return c.json({ error: shown }, 500)
})
