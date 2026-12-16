import { NextRequest } from 'next/server'
import { handleAdminReportPatch } from '@/server/src/routes/admin-manage'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminReportPatch(request, id)
}
