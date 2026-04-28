"use client"

import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

function Result() {
  const params = useSearchParams()
  const success = params.get("success") === "1"
  const name = params.get("name") ?? "멘토"
  const error = params.get("error")

  const errorMessages: Record<string, string> = {
    no_refresh_token: "Google에서 토큰을 반환하지 않았습니다. 다시 시도해 주세요.",
    token_exchange_failed: "인증 처리 중 오류가 발생했습니다. 다시 시도해 주세요.",
    mentor_not_found: "멘토 정보를 찾을 수 없습니다.",
    invalid_request: "잘못된 요청입니다.",
    access_denied: "캘린더 접근이 거부되었습니다.",
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-md w-full text-center">
        {success ? (
          <>
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">캘린더 연동 완료</h1>
            <p className="text-gray-500 text-sm">
              <span className="font-semibold text-gray-700">{name}</span> 멘토님의 Google 캘린더가 성공적으로 연동되었습니다.<br />
              이제 스타트업 대표들이 가용 시간을 확인하고 멘토링을 예약할 수 있습니다.
            </p>
            <p className="text-xs text-gray-400 mt-4">이 페이지를 닫아도 됩니다.</p>
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">연동 실패</h1>
            <p className="text-gray-500 text-sm">
              {error ? (errorMessages[error] ?? "알 수 없는 오류가 발생했습니다.") : "오류가 발생했습니다."}
            </p>
            <p className="text-xs text-gray-400 mt-4">이메일의 링크를 다시 클릭하거나 관리자에게 문의하세요.</p>
          </>
        )}
      </div>
    </div>
  )
}

export default function CalendarConnectResultPage() {
  return (
    <Suspense>
      <Result />
    </Suspense>
  )
}
