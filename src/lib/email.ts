import nodemailer from "nodemailer"

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
})

function formatKSTDate(date: Date) {
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Seoul",
  })
}

function formatKSTTime(date: Date) {
  return date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
  })
}

export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  await transporter.sendMail({
    from: `"멘토링 예약 시스템" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  })
}

export async function sendBookingConfirmation({
  toEmails,
  mentorName,
  startupName,
  startTime,
  endTime,
  meetLink,
  calendarLink,
}: {
  toEmails: string[]
  mentorName: string
  startupName: string
  startTime: Date
  endTime: Date
  meetLink?: string | null
  calendarLink?: string | null
}) {
  const dateStr = formatKSTDate(startTime)
  const startStr = formatKSTTime(startTime)
  const endStr = formatKSTTime(endTime)

  const html = `
    <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; background: #f9fafb; padding: 20px;">
      <div style="background: white; border-radius: 12px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="background: #2563eb; width: 48px; height: 48px; border-radius: 12px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: center;">
            <span style="font-size: 24px;">📅</span>
          </div>
          <h1 style="color: #111827; font-size: 22px; margin: 0;">멘토링 세션 예약 확정</h1>
          <p style="color: #6b7280; margin: 8px 0 0;">아래 일정으로 멘토링이 예약되었습니다</p>
        </div>

        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 20px; margin: 24px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; width: 80px; font-size: 14px;">멘토</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">${mentorName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">스타트업</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">${startupName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">날짜</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">${dateStr}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">시간</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600;">${startStr} – ${endStr}</td>
            </tr>
          </table>
        </div>

        ${
          meetLink
            ? `
          <div style="text-align: center; margin: 20px 0;">
            <a href="${meetLink}" style="display: inline-block; background: #2563eb; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px;">
              Google Meet 참여하기
            </a>
          </div>
        `
            : ""
        }

        ${
          calendarLink
            ? `
          <div style="text-align: center; margin: 12px 0;">
            <a href="${calendarLink}" style="display: inline-block; background: white; color: #2563eb; border: 1px solid #2563eb; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-size: 14px;">
              구글 캘린더에서 보기
            </a>
          </div>
        `
            : ""
        }

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
        <p style="color: #9ca3af; font-size: 12px; text-align: center; margin: 0;">
          이 메일은 멘토링 예약 시스템에서 자동 발송되었습니다.
        </p>
      </div>
    </div>
  `

  await transporter.sendMail({
    from: `"멘토링 예약 시스템" <${process.env.EMAIL_USER}>`,
    to: toEmails.join(", "),
    subject: `[멘토링 예약 확정] ${mentorName} 멘토 × ${startupName} — ${dateStr} ${startStr}`,
    html,
  })
}

export async function sendBookingCancellation({
  toEmails,
  mentorName,
  startupName,
  startTime,
}: {
  toEmails: string[]
  mentorName: string
  startupName: string
  startTime: Date
}) {
  const dateStr = formatKSTDate(startTime)
  const startStr = formatKSTTime(startTime)

  await transporter.sendMail({
    from: `"멘토링 예약 시스템" <${process.env.EMAIL_USER}>`,
    to: toEmails.join(", "),
    subject: `[멘토링 예약 취소] ${mentorName} 멘토 × ${startupName} — ${dateStr} ${startStr}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #dc2626;">멘토링 세션이 취소되었습니다</h2>
        <p><strong>멘토:</strong> ${mentorName}</p>
        <p><strong>스타트업:</strong> ${startupName}</p>
        <p><strong>원래 일정:</strong> ${dateStr} ${startStr}</p>
      </div>
    `,
  })
}
