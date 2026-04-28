import { NextRequest, NextResponse } from "next/server"
import { google } from "googleapis"
import { prisma } from "@/lib/prisma"

function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/calendar-callback`
  )
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code")
  const state = req.nextUrl.searchParams.get("state") // mentorId
  const error = req.nextUrl.searchParams.get("error")

  if (error) {
    return NextResponse.redirect(new URL(`/calendar-connect-result?error=${encodeURIComponent(error)}`, req.url))
  }

  if (!code || !state) {
    return NextResponse.redirect(new URL("/calendar-connect-result?error=invalid_request", req.url))
  }

  const mentor = await prisma.mentor.findUnique({ where: { id: state } })
  if (!mentor) {
    return NextResponse.redirect(new URL("/calendar-connect-result?error=mentor_not_found", req.url))
  }

  try {
    const oauth2Client = createOAuth2Client()
    const { tokens } = await oauth2Client.getToken(code)

    if (!tokens.refresh_token) {
      return NextResponse.redirect(new URL("/calendar-connect-result?error=no_refresh_token", req.url))
    }

    await prisma.mentorCalendarToken.upsert({
      where: { mentorId: mentor.id },
      update: {
        accessToken: tokens.access_token ?? null,
        refreshToken: tokens.refresh_token,
        scope: tokens.scope ?? "https://www.googleapis.com/auth/calendar",
        expiresAt: tokens.expiry_date ? Math.floor(tokens.expiry_date / 1000) : null,
      },
      create: {
        mentorId: mentor.id,
        accessToken: tokens.access_token ?? null,
        refreshToken: tokens.refresh_token,
        scope: tokens.scope ?? "https://www.googleapis.com/auth/calendar",
        expiresAt: tokens.expiry_date ? Math.floor(tokens.expiry_date / 1000) : null,
      },
    })

    return NextResponse.redirect(new URL(`/calendar-connect-result?success=1&name=${encodeURIComponent(mentor.name)}`, req.url))
  } catch {
    return NextResponse.redirect(new URL("/calendar-connect-result?error=token_exchange_failed", req.url))
  }
}
