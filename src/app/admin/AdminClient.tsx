"use client"

import { useState, useEffect, useCallback } from "react"
import { signOut } from "next-auth/react"

// ─── Types ───────────────────────────────────────────────────────────────────

interface Mentor {
  id: string; name: string; email: string
  expertise?: string | null; company?: string | null; bio?: string | null
  calendarId?: string | null
  calendarConnected?: boolean
}

interface StartupAssignment {
  id: string
  mentorId: string
  mentor: { id: string; name: string; company?: string | null }
}

interface Startup {
  id: string; name: string; email: string
  companyName?: string | null; industry?: string | null
  shortBio?: string | null; needs?: string | null
  assignments?: StartupAssignment[]
}

interface Booking {
  id: string; startTime: string; endTime: string; status: string; meetLink?: string | null
  mentor: { name: string }; startup: { name: string }
}

interface ScheduleDay {
  dayOfWeek: number; startTime: string; endTime: string; enabled: boolean
}

type MainTab = "mentors" | "startups" | "settings"

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"]

// ─── Korean Search Utility ────────────────────────────────────────────────────

const CHOSUNG = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']
function getChosung(str: string) {
  return str.split('').map(c => {
    const code = c.charCodeAt(0) - 0xAC00
    return (code >= 0 && code <= 11171) ? CHOSUNG[Math.floor(code / 588)] : c
  }).join('')
}
function matchKorean(text: string, query: string) {
  if (!query) return true
  const t = text.toLowerCase(), q = query.toLowerCase()
  if (t.includes(q)) return true
  if (/^[ㄱ-ㅎ]+$/.test(query)) return getChosung(text).includes(query)
  return false
}
function matchAny(texts: string[], query: string) {
  return texts.some(t => matchKorean(t, query))
}

// ─── Shared Styles ────────────────────────────────────────────────────────────

const thCls = "text-left px-3 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50 border-b border-gray-200 whitespace-nowrap"
const tdCls = "px-3 py-3 text-sm text-gray-700 border-b border-gray-100"

// ─── Main Component ───────────────────────────────────────────────────────────

export default function AdminClient({ adminEmail }: { adminEmail: string }) {
  const [mainTab, setMainTab] = useState<MainTab>("mentors")
  const [mentors, setMentors] = useState<Mentor[]>([])
  const [startups, setStartups] = useState<Startup[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const fetchAll = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [mRes, sRes, bRes] = await Promise.all([
        fetch("/api/mentors"), fetch("/api/startups"), fetch("/api/bookings"),
      ])
      if (!mRes.ok) throw new Error(`멘토 API 오류 (${mRes.status})`)
      if (!sRes.ok) throw new Error(`스타트업 API 오류 (${sRes.status})`)
      const [m, s, b] = await Promise.all([mRes.json(), sRes.json(), bRes.json()])
      setMentors(m.mentors ?? [])
      setStartups(s.startups ?? [])
      setBookings(b.bookings ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "알 수 없는 오류")
    } finally {
      setLoading(false)
    }
  }, [])

  const silentRefresh = useCallback(async () => {
    try {
      const [mRes, sRes, bRes] = await Promise.all([
        fetch("/api/mentors"), fetch("/api/startups"), fetch("/api/bookings"),
      ])
      if (!mRes.ok || !sRes.ok) return
      const [m, s, b] = await Promise.all([mRes.json(), sRes.json(), bRes.json()])
      setMentors(m.mentors ?? [])
      setStartups(s.startups ?? [])
      setBookings(b.bookings ?? [])
    } catch {}
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const showMsg = (msg: string, isError = false) => {
    if (isError) { setError(msg); setTimeout(() => setError(null), 4000) }
    else { setSuccess(msg); setTimeout(() => setSuccess(null), 4000) }
  }

  const confirmedCount = bookings.filter(b => b.status === "confirmed").length

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-gray-900">IT Park 멘토링 관리</h1>
            <p className="text-xs text-gray-400">{adminEmail}</p>
          </div>
          <button onClick={() => signOut({ callbackUrl: "/" })}
            className="text-sm text-gray-500 hover:text-gray-900 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 transition-colors">
            로그아웃
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="max-w-7xl mx-auto px-4 pt-4 grid grid-cols-3 gap-3">
        {[
          { label: "멘토", value: mentors.length },
          { label: "스타트업", value: startups.length },
          { label: "예약", value: confirmedCount },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-3 text-center">
            <p className="text-2xl font-bold text-blue-600">{s.value}</p>
            <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Notifications */}
      <div className="max-w-7xl mx-auto px-4 pt-3">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-2 text-sm text-red-700 flex items-start justify-between gap-3">
            <span className="break-all">{error}</span>
            <button onClick={fetchAll} className="shrink-0 text-red-600 underline font-medium">재시도</button>
          </div>
        )}
        {success && <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-2 text-sm text-green-700">{success}</div>}
      </div>

      {/* Main Tabs */}
      <div className="max-w-7xl mx-auto px-4 py-2">
        <div className="flex gap-1 border-b border-gray-200">
          {([
            { key: "mentors" as MainTab, label: "멘토" },
            { key: "startups" as MainTab, label: "스타트업" },
            { key: "settings" as MainTab, label: "프로그램 설정" },
          ]).map(t => (
            <button key={t.key}
              onClick={() => setMainTab(t.key)}
              className={`px-5 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                mainTab === t.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 pb-10">
        {loading && (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        )}

        {!loading && mainTab === "mentors" && (
          <MentorTab mentors={mentors} onRefresh={silentRefresh} showMsg={showMsg} />
        )}
        {!loading && mainTab === "startups" && (
          <StartupTab
            startups={startups}
            mentors={mentors}
            bookings={bookings}
            onRefresh={silentRefresh}
            showMsg={showMsg}
          />
        )}
        {!loading && mainTab === "settings" && (
          <SettingsTab showMsg={showMsg} />
        )}
      </div>
    </div>
  )
}

// ─── Mentor Tab ───────────────────────────────────────────────────────────────

function MentorTab({ mentors, onRefresh, showMsg }: {
  mentors: Mentor[]; onRefresh: () => void; showMsg: (m: string, err?: boolean) => void
}) {
  const [form, setForm] = useState({ email: "", name: "", bio: "", expertise: "", company: "" })
  const [searchQuery, setSearchQuery] = useState("")
  const [expertiseFilter, setExpertiseFilter] = useState("")
  const appUrl = typeof window !== "undefined" ? window.location.origin : ""

  const allExpertises = Array.from(new Set(
    mentors.flatMap(m => (m.expertise ?? "").split(",").map(e => e.trim())).filter(Boolean)
  ))

  const filtered = mentors.filter(m => {
    if (expertiseFilter && !(m.expertise ?? "").toLowerCase().includes(expertiseFilter.toLowerCase())) return false
    return matchAny([m.name, m.company ?? ""], searchQuery)
  })

  const handleAdd = async () => {
    if (!form.email || !form.name) return showMsg("이름과 이메일을 입력하세요", true)
    const res = await fetch("/api/mentors", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (!res.ok) return showMsg(data.error, true)
    showMsg("멘토 추가 완료")
    setForm({ email: "", name: "", bio: "", expertise: "", company: "" })
    onRefresh()
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`"${name}" 멘토를 삭제하시겠습니까?`)) return
    const res = await fetch(`/api/mentors/${id}`, { method: "DELETE" })
    if (!res.ok) return showMsg("삭제 실패", true)
    showMsg("멘토 삭제 완료"); onRefresh()
  }

  return (
    <div className="space-y-4 mt-4">
      {/* 서비스 계정 안내 배너 */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-sm text-blue-700 flex items-start gap-2">
        <span className="shrink-0 mt-0.5">ℹ️</span>
        <div>
          <span className="font-semibold">캘린더 자동 연동 방식 (서비스 계정)</span>
          <span className="ml-2 text-blue-500 text-xs">— 멘토가 개별 로그인 없이 캘린더를 공유합니다</span>
          <p className="mt-1 text-xs text-blue-600">
            서버에 <code className="bg-blue-100 px-1 rounded">GOOGLE_SERVICE_ACCOUNT_KEY</code>를 설정하면,
            멘토가 서비스 계정 이메일을 캘린더에 <strong>한 번만 공유</strong>하는 것으로 바쁜 시간이 자동 반영됩니다.
            각 행의 <strong>안내</strong> 버튼을 눌러 멘토에게 전달할 설정 방법을 확인하세요.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-3">멘토 추가</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="이름 *" className="input" />
          <input value={form.email} onChange={e => setForm(p => ({...p, email: e.target.value}))} placeholder="이메일 *" type="email" className="input" />
          <input value={form.company} onChange={e => setForm(p => ({...p, company: e.target.value}))} placeholder="소속 회사" className="input" />
          <input value={form.expertise} onChange={e => setForm(p => ({...p, expertise: e.target.value}))} placeholder="전문분야 (예: AI, 마케팅)" className="input" />
          <input value={form.bio} onChange={e => setForm(p => ({...p, bio: e.target.value}))} placeholder="멘토 소개" className="input sm:col-span-2" />
        </div>
        <button onClick={handleAdd} className="mt-3 btn-primary">멘토 추가</button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-gray-900 shrink-0">멘토 목록 ({filtered.length})</h2>
            <select value={expertiseFilter} onChange={e => setExpertiseFilter(e.target.value)}
              className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">전체 분야</option>
              {allExpertises.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="이름, 회사명 검색 (초성 검색 가능)"
            className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px]">
            <thead>
              <tr>
                <th className={thCls}>분야</th>
                <th className={thCls}>이름</th>
                <th className={thCls}>소속회사</th>
                <th className={thCls}>멘토 소개</th>
                <th className={thCls}>이메일</th>
                <th className={thCls}>예약링크</th>
                <th className={thCls}>캘린더 연동</th>
                <th className={thCls}>삭제</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-10 text-gray-400 text-sm">등록된 멘토가 없습니다</td></tr>
              ) : filtered.map(m => (
                <MentorRow key={m.id} m={m} appUrl={appUrl} onDelete={handleDelete} showMsg={showMsg} onCalendarIdSaved={onRefresh} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function MentorRow({ m, appUrl, onDelete, showMsg, onCalendarIdSaved }: {
  m: Mentor; appUrl: string
  onDelete: (id: string, name: string) => void
  showMsg: (msg: string, err?: boolean) => void
  onCalendarIdSaved: () => void
}) {
  const [editingCalId, setEditingCalId] = useState(false)
  const [calIdInput, setCalIdInput] = useState(m.calendarId ?? m.email)
  const [saving, setSaving] = useState(false)
  const [shareStatus, setShareStatus] = useState<"ok" | "no_access" | "no_sa" | null>(null)
  const [checkingShare, setCheckingShare] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const saEmail = process.env.NEXT_PUBLIC_SA_EMAIL ?? ""

  const handleSaveCalendarId = async () => {
    setSaving(true)
    try {
      const res = await fetch(`/api/mentors/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calendarId: calIdInput.trim() }),
      })
      const data = await res.json()
      if (!res.ok) return showMsg("저장 실패", true)
      setShareStatus(data.shareStatus)
      setEditingCalId(false)
      showMsg(`${m.name} 멘토 캘린더 ID 저장됨`)
      onCalendarIdSaved()
    } finally {
      setSaving(false)
    }
  }

  const handleCheckShare = async () => {
    setCheckingShare(true)
    try {
      const res = await fetch(`/api/mentors/${m.id}`)
      const data = await res.json()
      setShareStatus(data.shareStatus)
      if (data.shareStatus === "ok") showMsg(`${m.name} 멘토 캘린더 공유 확인됨 ✓`)
      else if (data.shareStatus === "no_sa") showMsg("서비스 계정 키가 설정되지 않았습니다", true)
      else showMsg("캘린더 공유가 확인되지 않습니다. 멘토에게 공유 설정을 요청하세요", true)
    } finally {
      setCheckingShare(false)
    }
  }

  const statusBadge = () => {
    if (shareStatus === "ok") return <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap">✓ 공유됨</span>
    if (shareStatus === "no_access") return <span className="inline-flex items-center gap-1 bg-red-50 text-red-600 text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap">공유 안됨</span>
    if (shareStatus === "no_sa") return <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-500 text-xs px-2 py-0.5 rounded-full whitespace-nowrap">SA 미설정</span>
    if (m.calendarConnected) return <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap">연결됨</span>
    return <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-400 text-xs px-2 py-0.5 rounded-full whitespace-nowrap">미연결</span>
  }

  return (
    <>
      <tr className="hover:bg-gray-50 transition-colors">
        <td className={tdCls}>
          {m.expertise
            ? <div className="flex flex-wrap gap-1">{m.expertise.split(",").map(e => <span key={e} className="bg-blue-50 text-blue-700 text-xs px-1.5 py-0.5 rounded">{e.trim()}</span>)}</div>
            : <span className="text-gray-300">—</span>}
        </td>
        <td className={`${tdCls} font-medium text-gray-900`}>{m.name}</td>
        <td className={tdCls}>{m.company ?? <span className="text-gray-300">—</span>}</td>
        <td className={tdCls}><span className="block max-w-36 truncate" title={m.bio ?? ""}>{m.bio ?? <span className="text-gray-300">—</span>}</span></td>
        <td className={tdCls}>{m.email}</td>
        <td className={tdCls}>
          <button
            onClick={() => { navigator.clipboard.writeText(`${appUrl}/book/${m.id}`); showMsg("링크 복사됨") }}
            className="text-blue-600 hover:text-blue-800 text-xs underline whitespace-nowrap">
            링크 복사
          </button>
        </td>

        {/* 캘린더 연동 셀 */}
        <td className={tdCls}>
          <div className="flex flex-col gap-1.5 min-w-[140px]">
            {statusBadge()}
            {editingCalId ? (
              <div className="flex flex-col gap-1">
                <input
                  value={calIdInput}
                  onChange={e => setCalIdInput(e.target.value)}
                  placeholder="캘린더 ID (보통 이메일)"
                  className="border border-blue-300 rounded px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 w-full"
                />
                <div className="flex gap-1">
                  <button onClick={handleSaveCalendarId} disabled={saving}
                    className="flex-1 bg-blue-600 text-white rounded px-2 py-1 text-xs font-medium disabled:opacity-50">
                    {saving ? "저장중" : "저장"}
                  </button>
                  <button onClick={() => setEditingCalId(false)}
                    className="text-gray-400 hover:text-gray-600 text-xs px-1">취소</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1">
                <button
                  onClick={async () => {
                    if (!confirm(`"${m.name}" 멘토에게 캘린더 연동 요청 이메일을 발송하시겠습니까?`)) return
                    const res = await fetch(`/api/admin/mentors/${m.id}/send-calendar-invite`, { method: "POST" })
                    if (!res.ok) return showMsg("이메일 발송 실패", true)
                    showMsg(`${m.name} 멘토에게 연동 요청 이메일 발송 완료`)
                  }}
                  className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded px-2 py-0.5 hover:bg-amber-100 whitespace-nowrap">
                  메일 요청
                </button>
                <button
                  onClick={async () => {
                    try {
                      const res = await fetch(`/api/admin/mentors/${m.id}/send-calendar-invite`)
                      const data = await res.json()
                      if (!res.ok || !data.url) return showMsg("링크 생성 실패", true)
                      await navigator.clipboard.writeText(data.url)
                      showMsg(`${m.name} 멘토 연동 링크 복사됨`)
                    } catch { showMsg("링크 복사 실패", true) }
                  }}
                  className="text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded px-2 py-0.5 hover:bg-blue-100 whitespace-nowrap">
                  링크 복사
                </button>
                {m.calendarId && (
                  <button onClick={handleCheckShare} disabled={checkingShare}
                    className="text-xs text-gray-500 hover:text-gray-700 underline whitespace-nowrap disabled:opacity-50">
                    {checkingShare ? "확인중" : "공유확인"}
                  </button>
                )}
              </div>
            )}
          </div>
        </td>

        <td className={tdCls}>
          <button onClick={() => onDelete(m.id, m.name)} className="text-red-400 hover:text-red-600 text-xs">삭제</button>
        </td>
      </tr>

      {/* 공유 안내 펼침 행 */}
      {showGuide && (
        <tr>
          <td colSpan={8} className="px-4 py-3 bg-amber-50 border-b border-amber-100">
            <div className="text-xs text-amber-800 space-y-1 max-w-2xl">
              <p className="font-semibold">📅 멘토 캘린더 공유 방법 — 멘토에게 아래 안내를 전달하세요</p>
              <ol className="list-decimal list-inside space-y-1 ml-1">
                <li>Google Calendar(calendar.google.com) 접속</li>
                <li>왼쪽 목록에서 본인 캘린더 옆 <strong>︙ → 설정 및 공유</strong> 클릭</li>
                <li><strong>특정 사용자와 공유</strong> 섹션에서 <strong>+ 사람 추가</strong></li>
                <li>이메일 입력: <code className="bg-amber-100 px-1 rounded font-mono">{saEmail || "서비스 계정 이메일 (관리자에게 확인)"}</code></li>
                <li>권한: <strong>한가함/바쁨 정보만 보기</strong> 선택 후 보내기</li>
              </ol>
              <p className="text-amber-600">이후 관리자 화면에서 &lsquo;공유확인&rsquo;을 눌러 연동 상태를 확인하세요.</p>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ─── Startup Tab ──────────────────────────────────────────────────────────────

function StartupTab({ startups, mentors, bookings, onRefresh, showMsg }: {
  startups: Startup[]; mentors: Mentor[]; bookings: Booking[]
  onRefresh: () => void; showMsg: (m: string, err?: boolean) => void
}) {
  const [form, setForm] = useState({ email: "", name: "", companyName: "", industry: "", shortBio: "", needs: "" })
  const [searchQuery, setSearchQuery] = useState("")
  const [industryFilter, setIndustryFilter] = useState("")
  const [selectedStartup, setSelectedStartup] = useState<Startup | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)

  const allIndustries = Array.from(new Set(startups.map(s => s.industry ?? "").filter(Boolean)))

  const filtered = startups.filter(s => {
    if (industryFilter && (s.industry ?? "").toLowerCase() !== industryFilter.toLowerCase()) return false
    return matchAny([s.name, s.companyName ?? "", s.industry ?? ""], searchQuery)
  })

  const handleAdd = async () => {
    if (!form.email || !form.name) return showMsg("이름과 이메일을 입력하세요", true)
    const res = await fetch("/api/startups", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (!res.ok) return showMsg(data.error, true)
    showMsg("스타트업 추가 완료")
    setForm({ email: "", name: "", companyName: "", industry: "", shortBio: "", needs: "" })
    setShowAddForm(false)
    onRefresh()
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`"${name}"을 삭제하시겠습니까?`)) return
    const res = await fetch(`/api/startups/${id}`, { method: "DELETE" })
    if (!res.ok) return showMsg("삭제 실패", true)
    showMsg("삭제 완료"); onRefresh()
    if (selectedStartup?.id === id) setSelectedStartup(null)
  }

  const openDetail = (s: Startup) => {
    setSelectedStartup(s)
  }

  const getAssignedMentor = (s: Startup) => s.assignments?.[0]?.mentor ?? null

  return (
    <div className="space-y-4 mt-4">
      {/* Add button + filters */}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-2 flex-1 min-w-0">
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="스타트업 검색 (초성 검색 가능)"
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
          <select value={industryFilter} onChange={e => setIndustryFilter(e.target.value)}
            className="border border-gray-200 rounded-lg px-2.5 py-2 text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white shrink-0">
            <option value="">전체 분야</option>
            {allIndustries.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
        <button onClick={() => setShowAddForm(p => !p)} className="btn-primary shrink-0">
          {showAddForm ? "취소" : "+ 스타트업 추가"}
        </button>
      </div>

      {/* Add form */}
      {showAddForm && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-3">스타트업 추가</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} placeholder="대표자 이름 *" className="input" />
            <input value={form.email} onChange={e => setForm(p => ({...p, email: e.target.value}))} placeholder="이메일 *" type="email" className="input" />
            <input value={form.companyName} onChange={e => setForm(p => ({...p, companyName: e.target.value}))} placeholder="회사명" className="input" />
            <input value={form.industry} onChange={e => setForm(p => ({...p, industry: e.target.value}))} placeholder="산업 분야 (예: AI, 헬스케어)" className="input" />
            <input value={form.shortBio} onChange={e => setForm(p => ({...p, shortBio: e.target.value}))} placeholder="회사 짧은 소개" className="input sm:col-span-2" />
            <textarea value={form.needs} onChange={e => setForm(p => ({...p, needs: e.target.value}))} placeholder="멘토링 니즈 (어떤 도움이 필요한지)" className="input sm:col-span-2 resize-none" rows={3} />
          </div>
          <button onClick={handleAdd} className="mt-3 btn-primary">추가</button>
        </div>
      )}

      {/* Card grid */}
      <div>
        <p className="text-xs text-gray-400 mb-3">스타트업 {filtered.length}개 · 카드를 클릭하면 세부정보와 예약현황을 볼 수 있습니다</p>
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-gray-400 text-sm">
            {searchQuery || industryFilter ? "검색 결과가 없습니다" : "등록된 스타트업이 없습니다"}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(s => {
              const assignedMentor = getAssignedMentor(s)
              const appUrl = typeof window !== "undefined" ? window.location.origin : ""
              return (
                <StartupCard
                  key={s.id}
                  startup={s}
                  assignedMentor={assignedMentor}
                  appUrl={appUrl}
                  onClick={() => openDetail(s)}
                  onDelete={handleDelete}
                  showMsg={showMsg}
                />
              )
            })}
          </div>
        )}
      </div>

      {/* Detail modal */}
      {selectedStartup && (
        <StartupDetailModal
          startup={selectedStartup}
          mentors={mentors}
          bookings={bookings.filter(b => b.startup.name === selectedStartup.name)}
          onClose={() => setSelectedStartup(null)}
          onRefresh={async () => { await onRefresh(); }}
          showMsg={showMsg}
        />
      )}
    </div>
  )
}

function StartupCard({ startup, assignedMentor, appUrl, onClick, onDelete, showMsg }: {
  startup: Startup
  assignedMentor: { id: string; name: string; company?: string | null } | null
  appUrl: string
  onClick: () => void
  onDelete: (id: string, name: string) => void
  showMsg: (msg: string, err?: boolean) => void
}) {
  const handleLinkCopy = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!assignedMentor) return
    navigator.clipboard.writeText(`${appUrl}/book/${assignedMentor.id}`)
    showMsg("예약 링크 복사됨")
  }

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDelete(startup.id, startup.companyName ?? startup.name)
  }

  return (
    <div
      onClick={onClick}
      className="bg-white rounded-2xl border border-gray-200 p-5 cursor-pointer hover:border-blue-300 hover:shadow-md transition-all group relative flex flex-col gap-3"
    >
      {/* Delete button */}
      <button
        onClick={handleDelete}
        className="absolute top-3 right-3 text-gray-200 hover:text-red-500 transition-colors p-1 rounded opacity-0 group-hover:opacity-100"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>

      {/* Industry badge */}
      <div className="flex items-center gap-2">
        {startup.industry ? (
          <span className="bg-purple-50 text-purple-700 text-xs font-medium px-2.5 py-1 rounded-full">{startup.industry}</span>
        ) : (
          <span className="bg-gray-100 text-gray-400 text-xs px-2.5 py-1 rounded-full">분야 미입력</span>
        )}
      </div>

      {/* Company + rep */}
      <div>
        <p className="font-bold text-gray-900 text-base leading-tight">
          {startup.companyName ?? startup.name}
        </p>
        <p className="text-sm text-gray-500 mt-0.5">{startup.name} 대표</p>
      </div>

      {/* Short bio */}
      {startup.shortBio && (
        <p className="text-sm text-gray-600 leading-relaxed line-clamp-2">{startup.shortBio}</p>
      )}

      {/* Email */}
      <p className="text-xs text-gray-400 truncate">{startup.email}</p>

      {/* Assigned mentor */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
        <div className="min-w-0">
          {assignedMentor ? (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
              <span className="text-xs font-medium text-gray-700 truncate">{assignedMentor.name} 멘토</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-gray-300 shrink-0" />
              <span className="text-xs text-gray-400">미배정</span>
            </div>
          )}
        </div>
        {assignedMentor && (
          <button
            onClick={handleLinkCopy}
            className="text-xs text-blue-600 hover:text-blue-800 shrink-0 underline"
          >
            예약링크
          </button>
        )}
      </div>
    </div>
  )
}

function StartupDetailModal({ startup, mentors, bookings, onClose, onRefresh, showMsg }: {
  startup: Startup
  mentors: Mentor[]
  bookings: Booking[]
  onClose: () => void
  onRefresh: () => Promise<void>
  showMsg: (msg: string, err?: boolean) => void
}) {
  const [assignments, setAssignments] = useState<StartupAssignment[]>(startup.assignments ?? [])
  const [selMentor, setSelMentor] = useState("")
  const [saving, setSaving] = useState(false)
  const appUrl = typeof window !== "undefined" ? window.location.origin : ""

  const assignedMentorIds = new Set(assignments.map(a => a.mentorId))
  const unassignedMentors = mentors.filter(m => !assignedMentorIds.has(m.id))

  const handleAssign = async () => {
    if (!selMentor) return showMsg("멘토를 선택하세요", true)
    setSaving(true)
    const res = await fetch("/api/admin/assignments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mentorId: selMentor, startupId: startup.id }),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) return showMsg(data.error, true)
    setAssignments(prev => [...prev, data.assignment])
    setSelMentor("")
    showMsg("멘토 배정 완료")
    await onRefresh()
  }

  const handleUnassign = async (assignmentId: string, mentorName: string) => {
    if (!confirm(`"${mentorName}" 멘토 배정을 해제하시겠습니까?`)) return
    const res = await fetch("/api/admin/assignments", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: assignmentId }),
    })
    if (!res.ok) return showMsg("배정 해제 실패", true)
    setAssignments(prev => prev.filter(a => a.id !== assignmentId))
    showMsg("배정 해제 완료")
    await onRefresh()
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white z-10">
          <div>
            <h2 className="font-bold text-gray-900 text-lg">{startup.companyName ?? startup.name}</h2>
            <p className="text-sm text-gray-500">{startup.name} 대표</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 p-1">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Basic info */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">분야</p>
              {startup.industry
                ? <span className="bg-purple-50 text-purple-700 text-xs font-medium px-2.5 py-1 rounded-full">{startup.industry}</span>
                : <span className="text-gray-400">—</span>}
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">이메일</p>
              <p className="text-gray-700">{startup.email}</p>
            </div>
            {startup.shortBio && (
              <div className="col-span-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">회사 소개</p>
                <p className="text-gray-700 leading-relaxed">{startup.shortBio}</p>
              </div>
            )}
          </div>

          {/* Needs */}
          {startup.needs && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-2">멘토링 니즈</p>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{startup.needs}</p>
            </div>
          )}

          {/* Assigned mentors */}
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">배정된 멘토</p>
            {assignments.length === 0 ? (
              <p className="text-sm text-gray-400 py-3">배정된 멘토가 없습니다</p>
            ) : (
              <div className="space-y-2 mb-3">
                {assignments.map(a => (
                  <div key={a.id} className="flex items-center justify-between bg-blue-50 rounded-xl px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{a.mentor.name}</p>
                      {a.mentor.company && <p className="text-xs text-gray-500">{a.mentor.company}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => { navigator.clipboard.writeText(`${appUrl}/book/${a.mentorId}`); showMsg("링크 복사됨") }}
                        className="text-xs text-blue-600 hover:text-blue-800 underline"
                      >
                        예약링크
                      </button>
                      <button
                        onClick={() => handleUnassign(a.id, a.mentor.name)}
                        className="text-xs text-red-400 hover:text-red-600"
                      >
                        해제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Assign new mentor */}
            {unassignedMentors.length > 0 && (
              <div className="flex gap-2">
                <select value={selMentor} onChange={e => setSelMentor(e.target.value)} className="input flex-1">
                  <option value="">멘토 선택</option>
                  {unassignedMentors.map(m => (
                    <option key={m.id} value={m.id}>{m.name}{m.company ? ` (${m.company})` : ""}</option>
                  ))}
                </select>
                <button onClick={handleAssign} disabled={saving} className="btn-primary whitespace-nowrap disabled:opacity-50">
                  {saving ? "배정 중..." : "배정"}
                </button>
              </div>
            )}
          </div>

          {/* Booking history */}
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">예약 현황</p>
            {bookings.length === 0 ? (
              <p className="text-sm text-gray-400 py-3">예약 내역이 없습니다</p>
            ) : (
              <div className="space-y-2">
                {bookings.map(b => (
                  <div key={b.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{b.mentor.name} 멘토</p>
                      <p className="text-xs text-gray-500">
                        {new Date(b.startTime).toLocaleString("ko-KR", {
                          month: "short", day: "numeric", weekday: "short",
                          hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                        b.status === "confirmed" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}>
                        {b.status === "confirmed" ? "확정" : "취소"}
                      </span>
                      {b.meetLink && (
                        <a href={b.meetLink} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-blue-600 hover:text-blue-800 underline">
                          Meet
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Settings Tab ─────────────────────────────────────────────────────────────

function SettingsTab({ showMsg }: { showMsg: (m: string, err?: boolean) => void }) {
  const [slotDuration, setSlotDuration] = useState(60)
  const [schedule, setSchedule] = useState<ScheduleDay[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch("/api/admin/settings")
      .then(r => r.json())
      .then(data => {
        setSlotDuration(data.slotDuration ?? 60)
        setSchedule(data.schedule ?? [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const updateDay = (dayOfWeek: number, updates: Partial<ScheduleDay>) => {
    setSchedule(prev => prev.map(s => s.dayOfWeek === dayOfWeek ? { ...s, ...updates } : s))
  }

  const handleSave = async () => {
    setSaving(true)
    const res = await fetch("/api/admin/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotDuration, schedule }),
    })
    setSaving(false)
    if (!res.ok) return showMsg("저장 실패", true)
    showMsg("프로그램 설정 저장 완료")
  }

  if (loading) return (
    <div className="flex justify-center py-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )

  return (
    <div className="mt-4 space-y-4">
      {/* Slot duration */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-1">멘토링 세션 시간</h2>
        <p className="text-xs text-gray-400 mb-4">모든 예약에 동일하게 적용됩니다</p>
        <div className="flex gap-3">
          {[30, 60, 90].map(d => (
            <button
              key={d}
              onClick={() => setSlotDuration(d)}
              className={`flex-1 py-3 rounded-xl border-2 font-semibold transition-all text-center ${
                slotDuration === d
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-gray-200 text-gray-700 hover:border-blue-300"
              }`}
            >
              {d}분
            </button>
          ))}
        </div>
      </div>

      {/* Weekly schedule */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">예약 가능 요일 / 시간</h2>
          <p className="text-xs text-gray-400 mt-0.5">프로그램 전체에 적용되는 기본 스케줄입니다</p>
        </div>
        <div className="divide-y divide-gray-100">
          {schedule.map(s => (
            <div key={s.dayOfWeek} className={`px-5 py-4 flex items-center gap-4 ${!s.enabled ? "bg-gray-50 opacity-60" : ""}`}>
              <label className="flex items-center gap-2.5 w-20 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={e => updateDay(s.dayOfWeek, { enabled: e.target.checked })}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span className={`text-sm font-semibold ${s.enabled ? "text-gray-900" : "text-gray-400"}`}>
                  {DAY_NAMES[s.dayOfWeek]}요일
                </span>
              </label>
              {s.enabled ? (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={s.startTime}
                    onChange={e => updateDay(s.dayOfWeek, { startTime: e.target.value })}
                    className="input w-32"
                  />
                  <span className="text-gray-400 text-sm">~</span>
                  <input
                    type="time"
                    value={s.endTime}
                    onChange={e => updateDay(s.dayOfWeek, { endTime: e.target.value })}
                    className="input w-32"
                  />
                </div>
              ) : (
                <span className="text-sm text-gray-400">예약 불가</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving} className="btn-primary disabled:opacity-50 px-8">
          {saving ? "저장 중..." : "설정 저장"}
        </button>
      </div>
    </div>
  )
}
