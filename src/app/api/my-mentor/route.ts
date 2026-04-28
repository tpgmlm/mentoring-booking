import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ mentorId: null })

  const startup = await prisma.startup.findFirst({
    where: { user: { email: session.user.email } },
    include: {
      assignments: {
        include: { mentor: true },
        take: 1,
      },
    },
  })

  const first = startup?.assignments?.[0] ?? null
  return NextResponse.json({ mentorId: first?.mentor?.id ?? null })
}
