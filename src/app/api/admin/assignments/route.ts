import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const assignments = await prisma.assignment.findMany({
    include: {
      mentor: { select: { id: true, name: true, company: true } },
      startup: { select: { id: true, name: true, companyName: true } },
    },
  })
  return NextResponse.json({ assignments })
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const { mentorId, startupId } = await req.json()
  if (!mentorId || !startupId) {
    return NextResponse.json({ error: "멘토와 스타트업을 선택하세요" }, { status: 400 })
  }

  try {
    const assignment = await prisma.assignment.create({
      data: { mentorId, startupId },
      include: {
        mentor: { select: { id: true, name: true, company: true } },
        startup: { select: { id: true, name: true, companyName: true } },
      },
    })
    return NextResponse.json({ assignment })
  } catch {
    return NextResponse.json({ error: "이미 배정된 조합입니다" }, { status: 409 })
  }
}

export async function DELETE(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const { id } = await req.json()
  if (!id) return NextResponse.json({ error: "id가 필요합니다" }, { status: 400 })

  await prisma.assignment.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
