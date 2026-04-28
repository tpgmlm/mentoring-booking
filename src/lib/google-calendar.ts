import { google, calendar_v3 } from "googleapis"
import { prisma } from "./prisma"

const TIMEZONE = "Asia/Seoul"
const DEFAULT_SLOT_MINUTES = parseInt(process.env.SLOT_DURATION_MINUTES ?? "60")

function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
  )
}

async function getMentorCalendarClient(mentorId: string): Promise<calendar_v3.Calendar | null> {
  // 1순위: 관리자가 이메일로 연동한 전용 토큰
  const calToken = await prisma.mentorCalendarToken.findUnique({ where: { mentorId } })
  if (calToken?.refreshToken) {
    const oauth2Client = createOAuth2Client()
    oauth2Client.setCredentials({
      access_token: calToken.accessToken,
      refresh_token: calToken.refreshToken,
      expiry_date: calToken.expiresAt ? calToken.expiresAt * 1000 : undefined,
    })
    oauth2Client.on("tokens", async (tokens) => {
      await prisma.mentorCalendarToken.update({
        where: { mentorId },
        data: {
          ...(tokens.refresh_token && { refreshToken: tokens.refresh_token }),
          accessToken: tokens.access_token,
          expiresAt: tokens.expiry_date ? Math.floor(tokens.expiry_date / 1000) : null,
        },
      }).catch(() => {})
    })
    return google.calendar({ version: "v3", auth: oauth2Client })
  }

  // 2순위: 멘토가 앱에 직접 로그인하여 캘린더 권한을 부여한 경우
  const mentor = await prisma.mentor.findUnique({
    where: { id: mentorId },
    include: { user: { include: { accounts: true } } },
  })
  if (!mentor) return null

  const googleAccount = mentor.user.accounts.find(a => a.provider === "google")
  if (!googleAccount?.refresh_token) return null
  if (!googleAccount.scope?.includes("calendar")) return null

  const oauth2Client = createOAuth2Client()
  oauth2Client.setCredentials({
    access_token: googleAccount.access_token,
    refresh_token: googleAccount.refresh_token,
    expiry_date: googleAccount.expires_at ? googleAccount.expires_at * 1000 : undefined,
  })
  oauth2Client.on("tokens", async (tokens) => {
    await prisma.account.update({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: googleAccount.providerAccountId,
        },
      },
      data: {
        ...(tokens.refresh_token && { refresh_token: tokens.refresh_token }),
        access_token: tokens.access_token,
        expires_at: tokens.expiry_date ? Math.floor(tokens.expiry_date / 1000) : null,
      },
    }).catch(() => {})
  })

  return google.calendar({ version: "v3", auth: oauth2Client })
}

export interface TimeSlot {
  start: string
  end: string
  available: boolean
}

export interface ProjectScheduleDay {
  dayOfWeek: number  // 0=Sun..6=Sat
  startTime: string  // "09:00"
  endTime: string    // "18:00"
  enabled: boolean
}

export async function getAvailableSlots(
  mentorId: string,
  dateStr: string,
  slotDurationMinutes?: number,
  projectSchedule?: ProjectScheduleDay | null
): Promise<TimeSlot[]> {
  const slotMs = (slotDurationMinutes ?? DEFAULT_SLOT_MINUTES) * 60 * 1000

  // Determine business hours for this day
  const date = new Date(`${dateStr}T12:00:00+09:00`)
  const dayOfWeek = date.getDay()

  let dayStart: Date
  let dayEnd: Date

  if (projectSchedule) {
    // Day disabled by project schedule → no slots
    if (!projectSchedule.enabled) return []

    const [sh, sm] = projectSchedule.startTime.split(":").map(Number)
    const [eh, em] = projectSchedule.endTime.split(":").map(Number)
    dayStart = new Date(`${dateStr}T${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}:00+09:00`)
    dayEnd   = new Date(`${dateStr}T${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}:00+09:00`)
  } else {
    // Default: Mon–Fri 09:00–18:00
    if (dayOfWeek === 0 || dayOfWeek === 6) return []
    dayStart = new Date(`${dateStr}T09:00:00+09:00`)
    dayEnd   = new Date(`${dateStr}T18:00:00+09:00`)
  }

  if (dayEnd <= dayStart) return []

  // Fetch mentor's Google Calendar busy times (graceful — if no token, skip)
  const busyTimes: { start: Date; end: Date }[] = []

  const calendarClient = await getMentorCalendarClient(mentorId)
  if (calendarClient) {
    try {
      const freebusyRes = await calendarClient.freebusy.query({
        requestBody: {
          timeMin: new Date(`${dateStr}T00:00:00+09:00`).toISOString(),
          timeMax: new Date(`${dateStr}T23:59:59+09:00`).toISOString(),
          timeZone: TIMEZONE,
          items: [{ id: "primary" }],
        },
      })
      const raw = freebusyRes.data.calendars?.primary?.busy ?? []
      busyTimes.push(...raw.map(b => ({ start: new Date(b.start!), end: new Date(b.end!) })))
    } catch {
      // Calendar API failed — continue without it
    }
  }

  // Also check bookings already in our DB
  const existingBookings = await prisma.booking.findMany({
    where: {
      mentorId,
      status: "confirmed",
      startTime: {
        gte: new Date(`${dateStr}T00:00:00+09:00`),
        lt:  new Date(`${dateStr}T23:59:59+09:00`),
      },
    },
  })
  busyTimes.push(...existingBookings.map(b => ({ start: b.startTime, end: b.endTime })))

  // Generate slots
  const slots: TimeSlot[] = []
  let current = dayStart.getTime()

  while (current + slotMs <= dayEnd.getTime()) {
    const slotStart = new Date(current)
    const slotEnd   = new Date(current + slotMs)

    const isBusy = busyTimes.some(busy => slotStart < busy.end && slotEnd > busy.start)
    slots.push({ start: slotStart.toISOString(), end: slotEnd.toISOString(), available: !isBusy })

    current += slotMs
  }

  return slots
}

export async function createCalendarEvent({
  mentorId, title, description, startTime, endTime, attendeeEmails, addMeetLink = true,
}: {
  mentorId: string; title: string; description?: string
  startTime: string; endTime: string; attendeeEmails: string[]; addMeetLink?: boolean
}) {
  const calendarClient = await getMentorCalendarClient(mentorId)
  if (!calendarClient) {
    throw new Error("멘토의 Google Calendar가 연결되어 있지 않습니다. 멘토에게 캘린더 연결을 요청하세요.")
  }

  const event = await calendarClient.events.insert({
    calendarId: "primary",
    sendUpdates: "all",
    conferenceDataVersion: addMeetLink ? 1 : 0,
    requestBody: {
      summary: title,
      description,
      start: { dateTime: startTime, timeZone: TIMEZONE },
      end:   { dateTime: endTime,   timeZone: TIMEZONE },
      attendees: attendeeEmails.map(email => ({ email })),
      ...(addMeetLink && {
        conferenceData: {
          createRequest: {
            requestId: `mentoring-${Date.now()}`,
            conferenceSolutionKey: { type: "hangoutsMeet" },
          },
        },
      }),
    },
  })

  const meetLink = event.data.conferenceData?.entryPoints?.find(
    ep => ep.entryPointType === "video"
  )?.uri

  return {
    eventId: event.data.id!,
    meetLink: meetLink ?? null,
    htmlLink: event.data.htmlLink ?? null,
  }
}

export async function cancelCalendarEvent(mentorId: string, eventId: string) {
  const calendarClient = await getMentorCalendarClient(mentorId)
  if (!calendarClient) return
  await calendarClient.events.delete({ calendarId: "primary", eventId, sendUpdates: "all" }).catch(() => {})
}
