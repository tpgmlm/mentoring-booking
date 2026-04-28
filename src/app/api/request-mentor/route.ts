import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"
import { sendEmail } from "@/lib/email"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim()).filter(Boolean)

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ requested: false })

  const startup = await prisma.startup.findFirst({
    where: { user: { email: session.user.email } },
    select: { mentorRequestSentAt: true },
  })

  return NextResponse.json({ requested: !!startup?.mentorRequestSentAt })
}

export async function POST() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 })

  const startup = await prisma.startup.findFirst({
    where: { user: { email: session.user.email } },
  })

  if (!startup) return NextResponse.json({ error: "계정을 찾을 수 없습니다" }, { status: 404 })

  // Already sent — do not send again
  if (startup.mentorRequestSentAt) {
    return NextResponse.json({ alreadySent: true })
  }

  // Mark as sent first (prevent double-send on retry)
  await prisma.startup.update({
    where: { id: startup.id },
    data: { mentorRequestSentAt: new Date() },
  })

  // Send email to all admin addresses
  for (const adminEmail of ADMIN_EMAILS) {
    await sendEmail({
      to: adminEmail,
      subject: `[멘토링] 멘토 배정 요청 — ${startup.name}`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="color:#1d4ed8;margin-bottom:8px">멘토 배정 요청</h2>
          <p style="color:#374151;margin-bottom:16px">다음 스타트업 대표님이 멘토 배정을 요청하셨습니다.</p>
          <table style="width:100%;border-collapse:collapse">
            <tr>
              <td style="padding:8px 0;color:#6b7280;width:80px">이름</td>
              <td style="padding:8px 0;font-weight:600">${startup.name}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#6b7280">이메일</td>
              <td style="padding:8px 0"><a href="mailto:${startup.email}">${startup.email}</a></td>
            </tr>
            ${startup.companyName ? `<tr><td style="padding:8px 0;color:#6b7280">회사명</td><td style="padding:8px 0">${startup.companyName}</td></tr>` : ""}
            ${startup.industry ? `<tr><td style="padding:8px 0;color:#6b7280">산업</td><td style="padding:8px 0">${startup.industry}</td></tr>` : ""}
          </table>
          <p style="color:#6b7280;font-size:14px;margin-top:24px">관리자 대시보드에서 멘토를 배정해 주세요.</p>
        </div>
      `,
    }).catch(() => {})
  }

  return NextResponse.json({ ok: true })
}
