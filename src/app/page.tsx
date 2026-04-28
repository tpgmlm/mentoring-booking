"use client"

import { signIn, signOut, useSession } from "next-auth/react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

export default function HomePage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [checking, setChecking] = useState(false)
  const [requested, setRequested] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [requestDone, setRequestDone] = useState(false)

  useEffect(() => {
    if (status !== "authenticated") return

    if (session.user.role === "admin") { router.push("/admin"); return }
    if (session.user.role === "mentor") { router.push("/mentor"); return }

    setChecking(true)
    fetch("/api/my-mentor")
      .then(r => r.json())
      .then(data => {
        if (data.mentorId) {
          router.push(`/book/${data.mentorId}`)
        } else {
          fetch("/api/request-mentor")
            .then(r => r.json())
            .then(d => { setRequested(d.requested); setChecking(false) })
            .catch(() => setChecking(false))
        }
      })
      .catch(() => setChecking(false))
  }, [session, status, router])

  const handleRequest = async () => {
    setRequesting(true)
    try {
      const res = await fetch("/api/request-mentor", { method: "POST" })
      const data = await res.json()
      if (data.ok || data.alreadySent) {
        setRequested(true)
        setRequestDone(true)
      }
    } finally {
      setRequesting(false)
    }
  }

  if (status === "loading" || checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
        <p className="text-sm text-gray-500">잠시만요...</p>
      </div>
    )
  }

  if (status === "unauthenticated") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full mx-4 text-center">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">IT Park 멘토링</h1>
          <p className="text-gray-500 mb-8 text-sm leading-relaxed">
            Google 계정으로 로그인하면<br />배정된 멘토와 세션을 예약할 수 있습니다.
          </p>
          <button
            onClick={() => signIn("google")}
            className="w-full flex items-center justify-center gap-3 border border-gray-300 rounded-xl py-3 px-6 hover:bg-gray-50 transition-colors font-medium text-gray-700"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Google로 로그인
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-sm w-full text-center">
        <div className="w-14 h-14 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-7 h-7 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-1">멘토가 아직 배정되지 않았습니다</h2>
        <p className="text-sm text-gray-500 mb-6">{session?.user?.name} ({session?.user?.email})</p>

        {requested ? (
          <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-700">
            {requestDone ? "배정 요청을 보냈습니다." : "이미 요청하셨습니다."} 담당자가 확인 후 배정해 드립니다.
          </div>
        ) : (
          <button
            onClick={handleRequest}
            disabled={requesting}
            className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {requesting ? "요청 중..." : "멘토 배정 요청하기"}
          </button>
        )}

        <button
          onClick={() => signOut({ callbackUrl: "/" })}
          className="mt-4 text-xs text-gray-400 hover:text-gray-600 underline"
        >
          로그아웃
        </button>
      </div>
    </div>
  )
}
