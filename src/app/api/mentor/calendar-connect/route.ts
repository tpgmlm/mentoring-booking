import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { google } from "googleapis"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.redirect(new URL("/", process.env.NEXTAUTH_URL!))
  }

  const mentor = await prisma.mentor.findFirst({
    where: { user: { email: session.user.email } },
  })
  if (!mentor) {
    return NextResponse.redirect(new URL("/", process.env.NEXTAUTH_URL!))
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/calendar-callback`
  )

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/calendar"],
    state: mentor.id,
    login_hint: mentor.email,
  })

  return NextResponse.redirect(authUrl)
}
