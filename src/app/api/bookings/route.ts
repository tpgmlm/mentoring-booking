import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"
import { createCalendarEvent, getAvailableSlots } from "@/lib/google-calendar"
import { sendBookingConfirmation } from "@/lib/email"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean)

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 })
  }

  const body = await req.json()
  const { mentorId, startTime, endTime, description } = body

  if (!mentorId || !startTime || !endTime) {
    return NextResponse.json({ error: "필수 항목이 누락되었습니다" }, { status: 400 })
  }

  const startup = await prisma.startup.findFirst({
    where: { user: { email: session.user.email! } },
  })
  if (!startup) {
    return NextResponse.json({ error: "스타트업 정보를 찾을 수 없습니다" }, { status: 404 })
  }

  const mentor = await prisma.mentor.findUnique({
    where: { id: mentorId },
    include: { user: true },
  })
  if (!mentor) {
    return NextResponse.json({ error: "멘토를 찾을 수 없습니다" }, { status: 404 })
  }

  // Validate duration against program settings
  const settings = await prisma.programSettings.findUnique({ where: { id: "default" } })
  const programDuration = settings?.slotDuration ?? 60
  const durationMs = new Date(endTime).getTime() - new Date(startTime).getTime()
  const durationMinutes = Math.round(durationMs / 60000)

  if (durationMinutes !== programDuration) {
    return NextResponse.json({ error: "올바르지 않은 세션 시간입니다" }, { status: 400 })
  }

  // Re-validate slot availability server-side
  const dateStr = new Date(startTime).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })
  const slots = await getAvailableSlots(mentorId, dateStr, durationMinutes)
  const slot = slots.find((s) => s.start === startTime && s.end === endTime)

  if (!slot?.available) {
    return NextResponse.json({ error: "선택한 시간이 이미 예약되었습니다. 다른 시간을 선택해 주세요" }, { status: 409 })
  }

  const attendeeEmails = [
    session.user.email!,
    mentor.user.email!,
    ...ADMIN_EMAILS,
  ].filter((v, i, arr) => arr.indexOf(v) === i)

  const title = `멘토링 세션: ${mentor.name} × ${startup.name}`

  let googleEventId: string | null = null
  let meetLink: string | null = null
  let calendarLink: string | null = null

  try {
    const calEvent = await createCalendarEvent({
      mentorId,
      title,
      description: description ?? `멘토링 세션\n멘토: ${mentor.name}\n스타트업: ${startup.name}`,
      startTime,
      endTime,
      attendeeEmails,
      addMeetLink: true,
    })
    googleEventId = calEvent.eventId
    meetLink = calEvent.meetLink
    calendarLink = calEvent.htmlLink
  } catch (err) {
    console.error("Google Calendar event creation failed:", err)
  }

  const booking = await prisma.booking.create({
    data: {
      mentorId,
      startupId: startup.id,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      title,
      description,
      googleEventId,
      meetLink,
      status: "confirmed",
    },
  })

  try {
    await sendBookingConfirmation({
      toEmails: attendeeEmails,
      mentorName: mentor.name,
      startupName: startup.name,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      meetLink,
      calendarLink,
    })
  } catch (err) {
    console.error("Email notification failed:", err)
  }

  return NextResponse.json({ booking, meetLink, calendarLink })
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 })
  }

  let bookings
  if (session.user.role === "admin") {
    bookings = await prisma.booking.findMany({
      include: { mentor: true, startup: true },
      orderBy: { startTime: "desc" },
    })
  } else if (session.user.role === "mentor") {
    const mentor = await prisma.mentor.findFirst({
      where: { user: { email: session.user.email! } },
    })
    bookings = mentor
      ? await prisma.booking.findMany({
          where: { mentorId: mentor.id },
          include: { startup: true, mentor: true },
          orderBy: { startTime: "desc" },
        })
      : []
  } else {
    const startup = await prisma.startup.findFirst({
      where: { user: { email: session.user.email! } },
    })
    bookings = startup
      ? await prisma.booking.findMany({
          where: { startupId: startup.id },
          include: { mentor: true, startup: true },
          orderBy: { startTime: "desc" },
        })
      : []
  }

  return NextResponse.json({ bookings })
}
