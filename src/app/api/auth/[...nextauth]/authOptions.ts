import { NextAuthOptions } from "next-auth"
import GoogleProvider from "next-auth/providers/google"
import { PrismaAdapter } from "@next-auth/prisma-adapter"
import { prisma } from "@/lib/prisma"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean)
const ADMIN_DOMAINS = (process.env.ADMIN_DOMAINS ?? "sparklabs.co.kr").split(",").map((e) => e.trim()).filter(Boolean)

function isAdmin(email: string) {
  return ADMIN_EMAILS.includes(email) || ADMIN_DOMAINS.some(domain => email.endsWith(`@${domain}`))
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // Basic scope for all logins. access_type=offline gives refresh_token for all users.
      // Calendar access is granted separately by mentors via /mentor page.
      authorization: {
        params: {
          scope: "openid email profile",
          access_type: "offline",
        },
      },
      // Allow linking Google account to a pre-created User record (admin-registered mentors/startups)
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false

      // Persist latest OAuth tokens (covers re-auth with expanded scopes like calendar)
      if (account?.provider === "google") {
        await prisma.account.updateMany({
          where: { provider: "google", providerAccountId: account.providerAccountId },
          data: {
            access_token: account.access_token ?? null,
            ...(account.refresh_token ? { refresh_token: account.refresh_token } : {}),
            expires_at: account.expires_at ?? null,
            scope: account.scope ?? null,
          },
        }).catch(() => {})
      }

      const dbUser = await prisma.user.findUnique({
        where: { email: user.email },
        include: { startup: true, mentor: true },
      })
      if (!dbUser) return true // PrismaAdapter handles user creation; nothing more to do

      // Admin email or domain → admin role
      if (isAdmin(user.email)) {
        await prisma.user.update({ where: { id: dbUser.id }, data: { role: "admin" } }).catch(() => {})
        return true
      }

      // If the admin pre-registered this email as a mentor, keep mentor role
      if (dbUser.role === "mentor") {
        if (!dbUser.mentor) {
          // Mentor record missing (edge case) — create it
          await prisma.mentor.create({
            data: { userId: dbUser.id, name: user.name ?? user.email, email: user.email },
          }).catch(() => {})
        }
        return true
      }

      // Everyone else → startup (create Startup record on first login if missing)
      if (dbUser.role !== "admin") {
        await prisma.user.update({ where: { id: dbUser.id }, data: { role: "startup" } }).catch(() => {})
        if (!dbUser.startup) {
          await prisma.startup.create({
            data: { userId: dbUser.id, name: user.name ?? user.email, email: user.email },
          }).catch(() => {})
        }
      }

      return true
    },

    async session({ session, user }) {
      // Admin check based on email takes priority (no DB timing issue)
      const isAdminUser = !!(session.user.email && isAdmin(session.user.email))
      if (isAdminUser) {
        session.user.id = user.id
        session.user.role = "admin"
        return session
      }
      const dbUser = await prisma.user.findUnique({ where: { id: user.id } })
      session.user.id = user.id
      session.user.role = dbUser?.role ?? "startup"
      return session
    },
  },
  pages: {
    signIn: "/",
  },
}
