import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"
import { checkCalendarShareStatus } from "@/lib/google-calendar"

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  await prisma.assignment.deleteMany({ where: { mentorId: params.id } })
  await prisma.booking.deleteMany({ where: { mentorId: params.id } })
  await prisma.mentor.delete({ where: { id: params.id } })

  return NextResponse.json({ ok: true })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const body = await req.json()
  const { calendarId } = body

  const mentor = await prisma.mentor.update({
    where: { id: params.id },
    data: { calendarId: calendarId ?? null },
  })

  // calendarId가 있으면 공유 상태 즉시 확인
  let shareStatus: "ok" | "no_access" | "no_sa" | null = null
  if (mentor.calendarId) {
    shareStatus = await checkCalendarShareStatus(mentor.calendarId)
  }

  return NextResponse.json({ mentor, shareStatus })
}

// GET: 공유 상태만 실시간 확인
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const mentor = await prisma.mentor.findUnique({ where: { id: params.id }, select: { calendarId: true } })
  if (!mentor?.calendarId) return NextResponse.json({ shareStatus: null })

  const shareStatus = await checkCalendarShareStatus(mentor.calendarId)
  return NextResponse.json({ shareStatus })
}
