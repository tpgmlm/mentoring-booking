import { redirect } from "next/navigation"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/authOptions"
import { prisma } from "@/lib/prisma"
import BookingClient from "./BookingClient"

interface Props {
  params: { mentorId: string }
}

export default async function BookingPage({ params }: Props) {
  const session = await getServerSession(authOptions)
  if (!session) {
    redirect(`/?callbackUrl=/book/${params.mentorId}`)
  }

  const mentor = await prisma.mentor.findUnique({
    where: { id: params.mentorId },
    include: { user: { select: { image: true } } },
  })

  if (!mentor) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-2xl font-bold text-gray-900 mb-2">멘토를 찾을 수 없습니다</p>
          <p className="text-gray-500">링크가 올바른지 확인해 주세요</p>
        </div>
      </div>
    )
  }

  const settings = await prisma.programSettings.findUnique({ where: { id: "default" } })
  const slotDuration = settings?.slotDuration ?? 60

  return (
    <BookingClient
      mentor={{
        id: mentor.id,
        name: mentor.name,
        email: mentor.email,
        bio: mentor.bio,
        expertise: mentor.expertise,
        company: mentor.company,
        image: mentor.user.image,
      }}
      slotDuration={slotDuration}
      currentUser={{
        name: session.user.name ?? "",
        email: session.user.email ?? "",
      }}
    />
  )
}
