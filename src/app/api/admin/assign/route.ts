import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth"

export async function GET() {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const assignments = await prisma.assignment.findMany({
    include: { mentor: true, startup: true },
    orderBy: { startup: { name: "asc" } },
  })
  return NextResponse.json({ assignments })
}

export async function DELETE(req: Request) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const { id } = await req.json()
  await prisma.assignment.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
