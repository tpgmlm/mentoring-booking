import { google, calendar_v3 } from "googleapis"
import { prisma } from "./prisma"

const TIMEZONE = "Asia/Seoul"
const DEFAULT_SLOT_MINUTES = parseInt(process.env.SLOT_DURATION_MINUTES ?? "60")

// 서비스 계정이 이벤트를 생성할 캘린더 ID
// 별도 회사 캘린더가 있으면 해당 ID, 없으면 서비스 계정 primary 사용
const COMPANY_CALENDAR_ID = process.env.GOOGLE_COMPANY_CALENDAR_ID ?? "primary"

// ── Service Account ────────────────────────────────────────────────────────────
// GOOGLE_SERVICE_ACCOUNT_KEY 환경변수에 서비스 계정 JSON 전체를 문자열로 저장
// 예: {"type":"service_account","project_id":"...","private_key":"...","client_email":"..."}

function createServiceAccountCalendar(impersonateEmail?: string): calendar_v3.Calendar | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY
  if (!raw) return null
  try {
    const credentials = JSON.parse(raw)
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/calendar"],
      // DWD: 멘토 이메일로 가장하여 해당 캘린더에 직접 접근
      // Google Workspace 관리 콘솔에서 도메인 전체 위임 설정 필요
      ...(impersonateEmail && { clientOptions: { subject: impersonateEmail } }),
    })
    return google.calendar({ version: "v3", auth })
  } catch {
    return null
  }
}

// ── Per-mentor OAuth fallback (기존 방식) ─────────────────────────────────────

function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
  )
}

async function getMentorOAuthClient(mentorId: string): Promise<calendar_v3.Calendar | null> {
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

  const mentor = await prisma.mentor.findUnique({
    where: { id: mentorId },
    include: { user: { include: { accounts: true } } },
  })
  if (!mentor) return null

  const googleAccount = mentor.user.accounts.find(a => a.provider === "google")
  if (!googleAccount?.refresh_token || !googleAccount.scope?.includes("calendar")) return null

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

// ── FreeBusy Query ─────────────────────────────────────────────────────────────
// 우선순위:
// 1) 서비스 계정 + mentor.calendarId (멘토가 SA 이메일에 free/busy 공유한 경우)
// 2) 멘토 개인 OAuth 토큰 (기존 연동 방식 — 하위 호환)

async function getMentorBusyTimes(
  mentorId: string,
  dateStr: string
): Promise<{ start: Date; end: Date }[]> {
  const timeMin = new Date(`${dateStr}T00:00:00+09:00`).toISOString()
  const timeMax = new Date(`${dateStr}T23:59:59+09:00`).toISOString()

  const mentor = await prisma.mentor.findUnique({
    where: { id: mentorId },
    select: { calendarId: true, email: true },
  })
  const calId = mentor?.calendarId || mentor?.email

  // 1순위: DWD — 서비스 계정이 멘토 이메일로 가장하여 직접 접근
  // Google Workspace 도메인 전체 위임 설정 시 멘토 알림/승인 없이 동작
  if (calId) {
    const dwdClient = createServiceAccountCalendar(calId)
    if (dwdClient) {
      try {
        const res = await dwdClient.freebusy.query({
          requestBody: { timeMin, timeMax, timeZone: TIMEZONE, items: [{ id: "primary" }] },
        })
        const busy = res.data.calendars?.primary?.busy ?? []
        // DWD 성공 시 바로 반환
        return busy.map(b => ({ start: new Date(b.start!), end: new Date(b.end!) }))
      } catch {
        // DWD 미설정 또는 도메인 외부 계정 → 다음 방법으로
      }
    }
  }

  // 2순위: 서비스 계정 + 멘토가 SA에 캘린더 공유한 경우
  const saClient = createServiceAccountCalendar()
  if (saClient && calId) {
    try {
      const res = await saClient.freebusy.query({
        requestBody: { timeMin, timeMax, timeZone: TIMEZONE, items: [{ id: calId }] },
      })
      const busy = res.data.calendars?.[calId]?.busy ?? []
      if (res.data.calendars?.[calId]) {
        return busy.map(b => ({ start: new Date(b.start!), end: new Date(b.end!) }))
      }
    } catch {
      // 공유 안 됨 → 다음으로
    }
  }

  // 3순위: 멘토 개인 OAuth (기존 방식 fallback)
  const oauthClient = await getMentorOAuthClient(mentorId)
  if (oauthClient) {
    try {
      const res = await oauthClient.freebusy.query({
        requestBody: { timeMin, timeMax, timeZone: TIMEZONE, items: [{ id: "primary" }] },
      })
      const busy = res.data.calendars?.primary?.busy ?? []
      return busy.map(b => ({ start: new Date(b.start!), end: new Date(b.end!) }))
    } catch {}
  }

  return []
}

// ── Types ──────────────────────────────────────────────────────────────────────

export interface TimeSlot {
  start: string
  end: string
  available: boolean
}

export interface ProjectScheduleDay {
  dayOfWeek: number
  startTime: string
  endTime: string
  enabled: boolean
}

// ── Available Slots ────────────────────────────────────────────────────────────

export async function getAvailableSlots(
  mentorId: string,
  dateStr: string,
  slotDurationMinutes?: number,
  projectSchedule?: ProjectScheduleDay | null
): Promise<TimeSlot[]> {
  const slotMs = (slotDurationMinutes ?? DEFAULT_SLOT_MINUTES) * 60 * 1000

  const date = new Date(`${dateStr}T12:00:00+09:00`)
  const dayOfWeek = date.getDay()

  let dayStart: Date
  let dayEnd: Date

  if (projectSchedule) {
    if (!projectSchedule.enabled) return []
    const [sh, sm] = projectSchedule.startTime.split(":").map(Number)
    const [eh, em] = projectSchedule.endTime.split(":").map(Number)
    dayStart = new Date(`${dateStr}T${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}:00+09:00`)
    dayEnd   = new Date(`${dateStr}T${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}:00+09:00`)
  } else {
    if (dayOfWeek === 0 || dayOfWeek === 6) return []
    dayStart = new Date(`${dateStr}T09:00:00+09:00`)
    dayEnd   = new Date(`${dateStr}T18:00:00+09:00`)
  }

  if (dayEnd <= dayStart) return []

  const busyTimes = await getMentorBusyTimes(mentorId, dateStr)

  // DB에 이미 확정된 예약도 busy로 처리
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

// ── Create Calendar Event ──────────────────────────────────────────────────────
// 우선순위:
// 1) 서비스 계정으로 회사 캘린더에 생성 + 참석자 초대 (권장)
// 2) 멘토 개인 OAuth로 멘토 캘린더에 직접 생성 (기존 방식 — fallback)

export async function createCalendarEvent({
  mentorId, title, description, startTime, endTime, attendeeEmails, addMeetLink = true,
}: {
  mentorId: string; title: string; description?: string
  startTime: string; endTime: string; attendeeEmails: string[]; addMeetLink?: boolean
}) {
  // 1순위: 서비스 계정
  const saClient = createServiceAccountCalendar()
  if (saClient) {
    const event = await saClient.events.insert({
      calendarId: COMPANY_CALENDAR_ID,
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

  // 2순위: 멘토 개인 OAuth fallback
  const oauthClient = await getMentorOAuthClient(mentorId)
  if (!oauthClient) {
    throw new Error("Google Calendar 설정이 완료되지 않았습니다. 서비스 계정 키(GOOGLE_SERVICE_ACCOUNT_KEY)를 환경변수에 추가하거나 멘토 캘린더를 연결하세요.")
  }

  const event = await oauthClient.events.insert({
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
  const saClient = createServiceAccountCalendar()
  if (saClient) {
    await saClient.events.delete({ calendarId: COMPANY_CALENDAR_ID, eventId, sendUpdates: "all" }).catch(() => {})
    return
  }
  const oauthClient = await getMentorOAuthClient(mentorId)
  if (oauthClient) {
    await oauthClient.events.delete({ calendarId: "primary", eventId, sendUpdates: "all" }).catch(() => {})
  }
}

// ── Calendar Share Status Check ───────────────────────────────────────────────
// 서비스 계정이 해당 캘린더에 freebusy 접근 가능한지 확인

export async function checkCalendarShareStatus(calendarId: string): Promise<"ok" | "no_access" | "no_sa"> {
  const saClient = createServiceAccountCalendar()
  if (!saClient) return "no_sa"

  const now = new Date()
  const timeMin = now.toISOString()
  const timeMax = new Date(now.getTime() + 60 * 60 * 1000).toISOString()

  try {
    const res = await saClient.freebusy.query({
      requestBody: { timeMin, timeMax, timeZone: TIMEZONE, items: [{ id: calendarId }] },
    })
    if (res.data.calendars?.[calendarId]) return "ok"
    return "no_access"
  } catch {
    return "no_access"
  }
}
