import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"

export async function GET() {
  const mentors = await prisma.mentor.findMany({
    include: {
      user: {
        select: {
          image: true,
          accounts: { select: { scope: true, refresh_token: true } },
        },
      },
      calendarToken: { select: { mentorId: true } },
    },
    orderBy: { name: "asc" },
  })

  const hasSa = !!process.env.GOOGLE_SERVICE_ACCOUNT_KEY

  const result = mentors.map(m => ({
    ...m,
    calendarId: m.calendarId ?? null,
    // SA 방식: calendarId 있으면 연동된 것으로 표시 (실제 공유 여부는 /api/mentors/[id] GET으로 확인)
    // OAuth 방식: 기존 토큰 보유 여부
    calendarConnected:
      (hasSa && !!m.calendarId) ||
      !!m.calendarToken ||
      m.user.accounts.some(a => !!a.refresh_token && !!a.scope?.includes("calendar")),
    user: { image: m.user.image },
    calendarToken: undefined,
  }))

  return NextResponse.json({ mentors: result })
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const { email, name, bio, expertise, company } = await req.json()

  if (!email) {
    return NextResponse.json({ error: "이메일이 필요합니다" }, { status: 400 })
  }

  const mentorName = (name ?? "").trim() || email

  let user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    user = await prisma.user.create({
      data: { email, name: mentorName, role: "mentor" },
    })
  } else {
    user = await prisma.user.update({
      where: { email },
      data: { role: "mentor" },
    })
  }

  const existingMentor = await prisma.mentor.findUnique({ where: { userId: user.id } })
  if (existingMentor) {
    const updated = await prisma.mentor.update({
      where: { id: existingMentor.id },
      data: { name: mentorName, bio, expertise, company },
    })
    return NextResponse.json({ mentor: updated })
  }

  const mentor = await prisma.mentor.create({
    data: { userId: user.id, name: mentorName, email, bio, expertise, company },
  })

  return NextResponse.json({ mentor })
}
