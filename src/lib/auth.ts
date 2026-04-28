import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean)

export async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session) return null

  const isAdmin =
    session.user.role === "admin" ||
    (session.user.email != null && ADMIN_EMAILS.includes(session.user.email))

  return isAdmin ? session : null
}

export async function requireAuth() {
  return getServerSession(authOptions)
}
