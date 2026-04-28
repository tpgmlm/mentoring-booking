import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  await prisma.assignment.deleteMany({ where: { startupId: params.id } })
  await prisma.booking.deleteMany({ where: { startupId: params.id } })
  await prisma.startup.delete({ where: { id: params.id } })

  return NextResponse.json({ ok: true })
}
