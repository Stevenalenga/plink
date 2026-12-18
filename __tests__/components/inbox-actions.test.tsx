import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConversationsProvider } from '@/components/chat/conversations-provider'
import { MessagesInbox } from '@/components/chat/messages-inbox'
import { MobileNav } from '@/components/mobile-nav'
import { NotificationBell } from '@/components/notification-bell'
import { api } from '@/lib/api'

jest.mock('@/lib/api', () => ({ api: jest.fn() }))
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/hooks/use-user', () => ({ useUser: () => ({ user: { id: 'me' }, isAuthenticated: true }) }))
jest.mock('next/navigation', () => ({
  usePathname: () => '/messages',
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}))

const mockApi = jest.mocked(api)
const notice = { id: 'one', kind: 'admin_notice:id:Welcome', read_at: null }
const chat = { id: 'chat', person: { id: 'friend', name: 'Ada' }, unread: 3 }

beforeEach(() => {
  mockApi.mockReset()
})

test('the bell distinguishes reading, dismissing one item, and clearing all', async () => {
  const second = { ...notice, id: 'two', kind: 'admin_notice:id:Hello' }
  mockApi.mockResolvedValue({ notifications: [notice, second] })
  render(<NotificationBell />)
  const bell = screen.getByRole('button', { name: 'Notifications' })
  fireEvent.click(bell)
  fireEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }))
  await waitFor(() => expect(bell).not.toHaveTextContent('2'))
  expect(mockApi).toHaveBeenCalledWith('/api/notifications', { method: 'PATCH' })
  expect(screen.getByText('Welcome')).toBeVisible()

  mockApi.mockResolvedValue({ notifications: [{ ...second, read_at: 'now' }] })
  fireEvent.click(screen.getByRole('button', { name: 'Clear notification: Welcome' }))
  await waitFor(() => expect(screen.queryByText('Welcome')).toBeNull())
  expect(mockApi).toHaveBeenCalledWith('/api/notifications/one', { method: 'DELETE' })
  expect(screen.getByText('Hello')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
  expect(await screen.findByText('No notifications')).toBeVisible()
  expect(mockApi).toHaveBeenCalledWith('/api/notifications', { method: 'DELETE' })
})

test('a failed mark-all keeps counts; retry updates inbox and mobile badge together', async () => {
  mockApi.mockResolvedValueOnce({ conversations: [chat] })
    .mockRejectedValueOnce(new Error('Try again'))
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValueOnce({ conversations: [{ ...chat, unread: 0 }] })
  render(
    <ConversationsProvider active inInbox>
      <MessagesInbox />
      <MobileNav />
    </ConversationsProvider>
  )
  expect(await screen.findAllByText('3')).toHaveLength(2)
  const button = screen.getByRole('button', { name: 'Mark all as read' })
  fireEvent.click(button)
  expect(await screen.findByText('Try again')).toBeVisible()
  expect(screen.getAllByText('3')).toHaveLength(2)
  fireEvent.click(button)
  await waitFor(() => expect(screen.queryAllByText('3')).toHaveLength(0))
  expect(mockApi).toHaveBeenCalledWith('/api/conversations', { method: 'PATCH' })
  expect(button).toBeDisabled()
  expect(screen.getByText('Ada')).toBeVisible()
})
