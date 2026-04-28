import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"

export async function GET() {
  const startups = await prisma.startup.findMany({
    include: {
      user: { select: { image: true } },
      assignments: {
        include: { mentor: { select: { id: true, name: true, company: true } } },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  })
  return NextResponse.json({ startups })
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const { email, name, companyName, industry, shortBio, needs } = await req.json()
  if (!email || !name) {
    return NextResponse.json({ error: "이름과 이메일이 필요합니다" }, { status: 400 })
  }

  let user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    user = await prisma.user.create({ data: { email, name, role: "startup" } })
  } else {
    await prisma.user.update({ where: { email }, data: { role: "startup" } })
  }

  const existing = await prisma.startup.findUnique({ where: { userId: user.id } })
  if (existing) {
    const updated = await prisma.startup.update({
      where: { id: existing.id },
      data: { name, companyName, industry, shortBio, needs },
    })
    return NextResponse.json({ startup: updated })
  }

  const startup = await prisma.startup.create({
    data: { userId: user.id, name, email, companyName, industry, shortBio, needs },
  })
  return NextResponse.json({ startup })
}
