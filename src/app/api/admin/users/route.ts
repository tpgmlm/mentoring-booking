import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"

export async function GET() {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const users = await prisma.user.findMany({
    include: { mentor: true, startup: true },
    orderBy: { email: "asc" },
  })
  return NextResponse.json({ users })
}

export async function PATCH(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const { userId, role } = await req.json()
  if (!userId || !["admin", "mentor", "startup"].includes(role)) {
    return NextResponse.json({ error: "잘못된 요청입니다" }, { status: 400 })
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { role },
  })

  // Ensure mentor/startup record exists
  if (role === "mentor" && user.email) {
    const existing = await prisma.mentor.findUnique({ where: { userId } })
    if (!existing) {
      await prisma.mentor.create({
        data: { userId, name: user.name ?? user.email, email: user.email },
      })
    }
  }
  if (role === "startup" && user.email) {
    const existing = await prisma.startup.findUnique({ where: { userId } })
    if (!existing) {
      await prisma.startup.create({
        data: { userId, name: user.name ?? user.email, email: user.email },
      })
    }
  }

  return NextResponse.json({ user })
}
