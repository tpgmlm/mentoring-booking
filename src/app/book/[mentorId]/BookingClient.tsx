"use client"

import { useState, useEffect, useCallback } from "react"
import Image from "next/image"
import { signOut } from "next-auth/react"

interface TimeSlot {
  start: string
  end: string
  available: boolean
}

interface Mentor {
  id: string
  name: string
  email: string
  bio?: string | null
  expertise?: string | null
  company?: string | null
  image?: string | null
}

interface Props {
  mentor: Mentor
  slotDuration: number
  currentUser: { name: string; email: string }
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"]
const MONTHS = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"]

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
  })
}

function toDateString(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export default function BookingClient({ mentor, slotDuration, currentUser }: Props) {
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [slots, setSlots] = useState<TimeSlot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null)
  const [description, setDescription] = useState("")
  const [booking, setBooking] = useState(false)
  const [booked, setBooked] = useState<{ meetLink?: string; calendarLink?: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetchSlots = useCallback(async (dateStr: string) => {
    setLoadingSlots(true)
    setSlots([])
    setSelectedSlot(null)
    setError(null)
    try {
      const params = new URLSearchParams({ date: dateStr, duration: String(slotDuration) })
      const res = await fetch(`/api/availability/${mentor.id}?${params}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSlots(data.slots ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "시간대 조회 실패")
    } finally {
      setLoadingSlots(false)
    }
  }, [mentor.id, slotDuration])

  useEffect(() => {
    if (selectedDate) fetchSlots(selectedDate)
  }, [selectedDate, fetchSlots])

  const handleBook = async () => {
    if (!selectedSlot) return
    setBooking(true)
    setError(null)
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorId: mentor.id,
          startTime: selectedSlot.start,
          endTime: selectedSlot.end,
          description: description.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setBooked({ meetLink: data.meetLink, calendarLink: data.calendarLink })
    } catch (err) {
      setError(err instanceof Error ? err.message : "예약 실패")
    } finally {
      setBooking(false)
    }
  }

  const isPrevDisabled = viewYear === today.getFullYear() && viewMonth === today.getMonth()

  const prevMonth = () => {
    if (isPrevDisabled) return
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  const firstDay = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const todayStr = toDateString(today.getFullYear(), today.getMonth(), today.getDate())
  const isBeforeToday = (dateStr: string) => dateStr < todayStr
  const availableSlotCount = slots.filter(s => s.available).length

  if (booked) {
    const startDate = new Date(selectedSlot!.start)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">예약 완료!</h2>
          <p className="text-gray-500 mb-6 text-sm">
            구글 캘린더에 일정이 추가되고 이메일이 발송되었습니다
          </p>

          <div className="bg-blue-50 rounded-xl p-4 mb-6 text-left space-y-1.5">
            <p className="text-sm text-gray-600"><span className="font-medium">멘토:</span> {mentor.name}</p>
            <p className="text-sm text-gray-600">
              <span className="font-medium">일시:</span>{" "}
              {startDate.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul" })}{" "}
              {formatTime(selectedSlot!.start)} – {formatTime(selectedSlot!.end)}
            </p>
            <p className="text-sm text-gray-600"><span className="font-medium">세션:</span> {slotDuration}분</p>
          </div>

          <div className="space-y-3">
            {booked.meetLink && (
              <a href={booked.meetLink} target="_blank" rel="noopener noreferrer"
                className="block w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors">
                Google Meet 참여하기
              </a>
            )}
            {booked.calendarLink && (
              <a href={booked.calendarLink} target="_blank" rel="noopener noreferrer"
                className="block w-full border border-blue-600 text-blue-600 py-3 rounded-xl font-medium hover:bg-blue-50 transition-colors">
                캘린더에서 확인하기
              </a>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-gray-900">IT Park 멘토링 예약</h1>
            <p className="text-xs text-gray-400">{currentUser.name} ({currentUser.email})</p>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            로그아웃
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4 lg:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left: 멘토 정보 */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sticky top-6">
              <div className="flex items-center gap-4 mb-4">
                {mentor.image ? (
                  <Image src={mentor.image} alt={mentor.name} width={64} height={64} className="rounded-full" />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-2xl">
                    {mentor.name[0]}
                  </div>
                )}
                <div>
                  <h2 className="font-bold text-gray-900 text-lg">{mentor.name}</h2>
                  {mentor.company && <p className="text-sm text-gray-500">{mentor.company}</p>}
                </div>
              </div>

              {mentor.expertise && (
                <div className="mb-3">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">전문 분야</p>
                  <div className="flex flex-wrap gap-2">
                    {mentor.expertise.split(",").map((tag, i) => (
                      <span key={i} className="bg-blue-50 text-blue-700 text-xs px-2.5 py-1 rounded-full font-medium">
                        {tag.trim()}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {mentor.bio && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">소개</p>
                  <p className="text-sm text-gray-600 leading-relaxed">{mentor.bio}</p>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="flex items-center gap-2 text-sm text-blue-600 font-medium">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  세션 {slotDuration}분
                </div>
              </div>
            </div>
          </div>

          {/* Right: 예약 단계 */}
          <div className="lg:col-span-2 space-y-4">

            {/* Step 1: 날짜 선택 */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold shrink-0">1</span>
                  날짜 선택
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    onClick={prevMonth}
                    disabled={isPrevDisabled}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <span className="font-semibold text-gray-900 text-sm min-w-[90px] text-center">
                    {viewYear}년 {MONTHS[viewMonth]}
                  </span>
                  <button onClick={nextMonth} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                    <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 mb-2">
                {WEEKDAYS.map((d) => (
                  <div key={d} className={`text-center text-xs font-medium py-1 ${d === "일" ? "text-red-400" : d === "토" ? "text-blue-400" : "text-gray-400"}`}>
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                  const dateStr = toDateString(viewYear, viewMonth, day)
                  const past = isBeforeToday(dateStr)
                  const selected = selectedDate === dateStr
                  const isToday = dateStr === todayStr
                  const dayOfWeek = new Date(viewYear, viewMonth, day).getDay()

                  return (
                    <button
                      key={day}
                      disabled={past}
                      onClick={() => { setSelectedDate(dateStr); setSelectedSlot(null) }}
                      className={`
                        aspect-square rounded-xl text-sm font-medium transition-all flex items-center justify-center
                        ${past ? "text-gray-300 cursor-not-allowed" : "hover:bg-blue-50 cursor-pointer"}
                        ${selected ? "bg-blue-600 text-white hover:bg-blue-600 shadow-sm" : ""}
                        ${isToday && !selected ? "ring-2 ring-blue-600 ring-offset-1 text-blue-600" : ""}
                        ${!past && !selected && dayOfWeek === 0 ? "text-red-400" : ""}
                        ${!past && !selected && dayOfWeek === 6 ? "text-blue-400" : ""}
                        ${!past && !selected && dayOfWeek > 0 && dayOfWeek < 6 ? "text-gray-700" : ""}
                      `}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Step 2: 시간 선택 */}
            {selectedDate && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold shrink-0">2</span>
                  <h3 className="font-semibold text-gray-900">
                    {new Date(selectedDate + "T12:00:00+09:00").toLocaleDateString("ko-KR", {
                      month: "long", day: "numeric", weekday: "short"
                    })} 시간 선택
                    {!loadingSlots && availableSlotCount > 0 && (
                      <span className="ml-2 text-sm text-gray-400 font-normal">— {availableSlotCount}개 가능</span>
                    )}
                  </h3>
                </div>
                <p className="text-xs text-gray-400 mb-4 ml-8">{slotDuration}분 세션</p>

                {loadingSlots ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                  </div>
                ) : error ? (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 text-center">
                    <p>{error}</p>
                    <button onClick={() => fetchSlots(selectedDate)} className="mt-2 text-red-600 underline text-xs">
                      다시 시도
                    </button>
                  </div>
                ) : slots.length === 0 ? (
                  <p className="text-center text-gray-400 py-8">이 날은 예약 가능한 시간이 없습니다</p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {slots.map((slot) => {
                      const isChosen = selectedSlot?.start === slot.start
                      return (
                        <button
                          key={slot.start}
                          disabled={!slot.available}
                          onClick={() => setSelectedSlot(isChosen ? null : slot)}
                          className={`
                            py-3 rounded-xl text-sm font-medium border transition-all
                            ${!slot.available
                              ? "bg-gray-100 text-gray-300 border-gray-100 cursor-not-allowed"
                              : isChosen
                              ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                              : "bg-white text-gray-700 border-gray-200 hover:border-blue-400 hover:text-blue-600"
                            }
                          `}
                        >
                          {formatTime(slot.start)}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: 예약 확인 */}
            {selectedSlot && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold shrink-0">3</span>
                  예약 확인
                </h3>

                <div className="space-y-2 mb-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">멘토</span>
                    <span className="font-medium">{mentor.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">날짜</span>
                    <span className="font-medium">
                      {new Date(selectedSlot.start).toLocaleDateString("ko-KR", {
                        year: "numeric", month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul"
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">시간</span>
                    <span className="font-medium">
                      {formatTime(selectedSlot.start)} – {formatTime(selectedSlot.end)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">세션</span>
                    <span className="font-medium">{slotDuration}분</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">예약자</span>
                    <span className="font-medium">{currentUser.name}</span>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    멘토링 주제 <span className="text-gray-400 font-normal text-xs">(선택사항)</span>
                  </label>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="멘토링에서 다루고 싶은 주제나 질문 사항을 미리 알려주세요"
                    className="w-full border border-blue-200 rounded-xl p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    rows={3}
                  />
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <p className="text-xs text-gray-500 mb-4">
                  예약 확정 시 구글 캘린더에 일정이 추가되고 멘토, 담당자에게 이메일이 발송됩니다.
                </p>

                <button
                  onClick={handleBook}
                  disabled={booking}
                  className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {booking ? (
                    <span className="flex items-center justify-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                      예약 처리 중...
                    </span>
                  ) : "예약 확정하기"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
