"use client"

import { useSession, signOut } from "next-auth/react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

export default function MentorPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [connected, setConnected] = useState<boolean | null>(null)
  const [checking, setChecking] = useState(true)
  const [autoConnecting, setAutoConnecting] = useState(false)

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/"); return }
    if (status !== "authenticated") return
    if (session.user.role !== "mentor") { router.replace("/"); return }

    fetch("/api/me/calendar-connected")
      .then(r => r.json())
      .then(d => {
        setConnected(d.connected)
        setChecking(false)
        // 캘린더 미연결이면 3초 후 자동으로 연결 시작 (전용 OAuth 엔드포인트 사용)
        if (!d.connected) {
          setAutoConnecting(true)
          setTimeout(() => {
            window.location.href = "/api/mentor/calendar-connect"
          }, 3000)
        }
      })
      .catch(() => setChecking(false))
  }, [session, status, router])

  const handleConnectNow = () => {
    window.location.href = "/api/mentor/calendar-connect"
  }

  if (status === "loading" || checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-md w-full">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
            <svg className="w-6 h-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900">멘토 캘린더 설정</h1>
            <p className="text-sm text-gray-500">{session?.user?.name} ({session?.user?.email})</p>
          </div>
        </div>

        {connected === false && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-5">
            <p className="text-sm font-semibold text-amber-800 mb-1">Google Calendar 연결 필요</p>
            <p className="text-xs text-amber-600">
              스타트업이 멘토님의 빈 시간을 확인하려면 구글 캘린더 연동이 필요합니다.
              {autoConnecting && " 잠시 후 자동으로 연결 화면이 열립니다..."}
            </p>
          </div>
        )}

        {connected === true && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-5 flex items-center gap-3">
            <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center shrink-0">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-green-800">Google Calendar 연결됨</p>
              <p className="text-xs text-green-600">멘토님의 가용 시간이 실시간으로 반영됩니다.</p>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {connected === false && (
            <button
              onClick={handleConnectNow}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white rounded-xl py-3 font-medium hover:bg-blue-700 transition-colors"
            >
              지금 바로 연결하기
            </button>
          )}
          {connected === true && (
            <button
              onClick={handleConnectNow}
              className="w-full text-sm text-blue-600 border border-blue-200 rounded-xl py-2.5 hover:bg-blue-50 transition-colors"
            >
              캘린더 재연결 (권한 갱신)
            </button>
          )}
          <button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="w-full text-sm text-gray-400 hover:text-gray-600 border border-gray-200 rounded-xl py-2.5 hover:bg-gray-50 transition-colors"
          >
            로그아웃
          </button>
        </div>
      </div>
    </div>
  )
}
