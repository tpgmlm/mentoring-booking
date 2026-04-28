import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

const DEFAULT_SCHEDULE = [0,1,2,3,4,5,6].map(d => ({
  dayOfWeek: d,
  startTime: "09:00",
  endTime: "18:00",
  enabled: d >= 1 && d <= 5,
}))

export async function GET() {
  const [settings, schedules] = await Promise.all([
    prisma.programSettings.findUnique({ where: { id: "default" } }),
    prisma.programSchedule.findMany({ orderBy: { dayOfWeek: "asc" } }),
  ])

  const fullSchedule = DEFAULT_SCHEDULE.map(def =>
    schedules.find(s => s.dayOfWeek === def.dayOfWeek) ?? def
  )

  return NextResponse.json({
    slotDuration: settings?.slotDuration ?? 60,
    schedule: fullSchedule,
  })
}

export async function PUT(req: NextRequest) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })

  const { slotDuration, schedule } = await req.json()

  await prisma.programSettings.upsert({
    where: { id: "default" },
    create: { id: "default", slotDuration: slotDuration ?? 60 },
    update: { slotDuration: slotDuration ?? 60 },
  })

  if (Array.isArray(schedule)) {
    for (const day of schedule) {
      await prisma.programSchedule.upsert({
        where: { dayOfWeek: day.dayOfWeek },
        create: {
          dayOfWeek: day.dayOfWeek,
          startTime: day.startTime,
          endTime: day.endTime,
          enabled: day.enabled,
        },
        update: {
          startTime: day.startTime,
          endTime: day.endTime,
          enabled: day.enabled,
        },
      })
    }
  }

  return NextResponse.json({ ok: true })
}
