import { NextRequest, NextResponse } from "next/server"
import { google } from "googleapis"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { sendEmail } from "@/lib/email"

function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/calendar-callback`
  )
}

export async function GET(_req: NextRequest, { params }: { params: { mentorId: string } }) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const mentor = await prisma.mentor.findUnique({ where: { id: params.mentorId } })
  if (!mentor) {
    return NextResponse.json({ error: "멘토를 찾을 수 없습니다" }, { status: 404 })
  }

  const oauth2Client = createOAuth2Client()
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/calendar"],
    state: mentor.id,
    login_hint: mentor.email,
  })

  return NextResponse.json({ url: authUrl })
}

export async function POST(req: NextRequest, { params }: { params: { mentorId: string } }) {
  const session = await requireAdmin()
  if (!session) {
    return NextResponse.json({ error: "관리자만 접근 가능합니다" }, { status: 403 })
  }

  const mentor = await prisma.mentor.findUnique({ where: { id: params.mentorId } })
  if (!mentor) {
    return NextResponse.json({ error: "멘토를 찾을 수 없습니다" }, { status: 404 })
  }

  const oauth2Client = createOAuth2Client()
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/calendar"],
    state: mentor.id,
    login_hint: mentor.email,
  })

  await sendEmail({
    to: mentor.email,
    subject: "[멘토링 예약 시스템] Google 캘린더 연동 요청",
    html: `
      <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; background: #f9fafb; padding: 20px;">
        <div style="background: white; border-radius: 12px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <div style="text-align: center; margin-bottom: 24px;">
            <div style="background: #2563eb; width: 48px; height: 48px; border-radius: 12px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: center;">
              <span style="font-size: 24px;">📅</span>
            </div>
            <h1 style="color: #111827; font-size: 22px; margin: 0;">Google 캘린더 연동 요청</h1>
            <p style="color: #6b7280; margin: 8px 0 0;">안녕하세요, ${mentor.name} 멘토님</p>
          </div>

          <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 20px; margin: 24px 0;">
            <p style="color: #1e40af; margin: 0; font-size: 15px; line-height: 1.6;">
              스타트업 대표들이 멘토님의 가용 시간을 확인하고 멘토링을 예약할 수 있도록
              <strong>Google 캘린더 연동</strong>이 필요합니다.<br><br>
              아래 버튼을 클릭하여 캘린더 접근 권한을 승인해 주세요.
              기존 일정이 있는 시간은 자동으로 차단되어 스타트업에게 노출되지 않습니다.
            </p>
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${authUrl}"
              style="display: inline-block; background: #2563eb; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 16px;">
              Google 캘린더 연동하기
            </a>
          </div>

          <p style="color: #9ca3af; font-size: 12px; text-align: center; margin: 24px 0 0; line-height: 1.6;">
            이 링크는 멘토링 예약 시스템 관리자가 발송한 연동 요청입니다.<br>
            요청하지 않은 경우 이 이메일을 무시하셔도 됩니다.
          </p>
        </div>
      </div>
    `,
  })

  return NextResponse.json({ ok: true })
}
