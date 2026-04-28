import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"
import { getAvailableSlots, ProjectScheduleDay } from "@/lib/google-calendar"

export async function GET(req: NextRequest, { params }: { params: { mentorId: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 })

  const date = req.nextUrl.searchParams.get("date")
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "날짜 형식이 올바르지 않습니다 (YYYY-MM-DD)" }, { status: 400 })
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (new Date(date + "T00:00:00+09:00") < today) {
    return NextResponse.json({ slots: [] })
  }

  // Use program slot duration
  const settings = await prisma.programSettings.findUnique({ where: { id: "default" } })
  const slotDuration = settings?.slotDuration ?? 60

  // Use program schedule for the given day of week
  const dayOfWeek = new Date(date + "T12:00:00+09:00").getDay()
  const scheduleRecord = await prisma.programSchedule.findUnique({
    where: { dayOfWeek },
  })

  let programScheduleDay: ProjectScheduleDay | null = null
  if (scheduleRecord) {
    programScheduleDay = {
      dayOfWeek: scheduleRecord.dayOfWeek,
      startTime: scheduleRecord.startTime,
      endTime: scheduleRecord.endTime,
      enabled: scheduleRecord.enabled,
    }
  } else {
    // Default: weekdays enabled, weekends disabled
    programScheduleDay = {
      dayOfWeek,
      startTime: "09:00",
      endTime: "18:00",
      enabled: dayOfWeek >= 1 && dayOfWeek <= 5,
    }
  }

  try {
    const slots = await getAvailableSlots(params.mentorId, date, slotDuration, programScheduleDay)
    return NextResponse.json({ slots, slotDuration })
  } catch (err) {
    const message = err instanceof Error ? err.message : "서버 오류"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
