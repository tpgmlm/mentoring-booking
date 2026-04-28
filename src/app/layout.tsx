import type { Metadata } from "next"
import "./globals.css"
import Providers from "./Providers"

export const metadata: Metadata = {
  title: "멘토링 예약 시스템",
  description: "스타트업 멘토링 세션 예약 플랫폼",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-gray-50 min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
