# 멘토링 예약 시스템 설치 가이드

## 1. 필수 준비사항

### Google Cloud Console 설정
1. [Google Cloud Console](https://console.cloud.google.com) 접속
2. 새 프로젝트 생성
3. **API 및 서비스 > 라이브러리** 에서 다음 API 활성화:
   - Google Calendar API
   - Google People API
4. **API 및 서비스 > 사용자 인증 정보** > OAuth 2.0 클라이언트 ID 생성
   - 애플리케이션 유형: 웹 애플리케이션
   - 승인된 리디렉션 URI에 추가:
     - `http://localhost:3000/api/auth/callback/google` (개발용)
     - `https://yourdomain.com/api/auth/callback/google` (배포용)
5. OAuth 동의 화면에서 스코프 추가: `../auth/calendar`

### Gmail 앱 비밀번호 설정 (이메일 발송용)
1. Google 계정 > 보안 > 2단계 인증 활성화
2. 앱 비밀번호 생성 (이메일 알림 발송용)

## 2. 환경 변수 설정

`.env.example`을 `.env`로 복사하고 값 입력:

```bash
cp .env.example .env
```

```env
GOOGLE_CLIENT_ID=your_client_id
GOOGLE_CLIENT_SECRET=your_client_secret
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=랜덤문자열_openssl_rand_-base64_32로_생성
DATABASE_URL="file:./dev.db"
ADMIN_EMAILS=your@email.com,another@email.com
EMAIL_USER=your_gmail@gmail.com
EMAIL_PASSWORD=gmail_app_password
BUSINESS_HOURS_START=9
BUSINESS_HOURS_END=18
SLOT_DURATION_MINUTES=60
```

## 3. 설치 및 실행

```bash
# 의존성 설치
npm install

# 데이터베이스 초기화
npm run db:push

# 개발 서버 실행
npm run dev
```

## 4. 사용 흐름

### 관리자
1. `http://localhost:3000` 접속 → Google 로그인
2. ADMIN_EMAILS에 등록된 이메일로 로그인하면 자동으로 `/admin` 으로 이동
3. **멘토 관리** 탭: 멘토 이메일, 소개, 전문분야 입력 후 추가
4. **사용자 관리** 탭: 로그인한 사용자의 역할 변경 (스타트업 ↔ 멘토 ↔ 관리자)
5. **예약 링크** 탭: 스타트업 ↔ 멘토 배정 후 링크 복사 → 스타트업 대표에게 전달

### 멘토
1. 관리자가 공유한 링크로 먼저 한 번 로그인 (Google Calendar 권한 승인)
2. 이후 구글 캘린더에 일정 등록하면 자동으로 예약 불가 시간으로 표시됨

### 스타트업 대표
1. 담당자로부터 받은 링크 접속: `/book/[멘토ID]`
2. Google 로그인
3. 캘린더에서 날짜 선택 → 가능한 시간대만 흰색으로 표시
4. 원하는 시간 선택 → 예약 확정
5. 자동으로:
   - 멘토 Google Calendar에 일정 생성 (스타트업, 멘토, 담당자 초대)
   - Google Meet 링크 자동 생성
   - 이메일 발송 (멘토 + 스타트업 + 담당자)

## 5. 배포 (Vercel 권장)

```bash
# Vercel CLI 설치
npm i -g vercel

# 배포
vercel

# 환경 변수는 Vercel 대시보드 > Settings > Environment Variables에 입력
```

SQLite 대신 PostgreSQL 사용 시 `prisma/schema.prisma`에서 provider를 `postgresql`로 변경하고
DATABASE_URL을 PostgreSQL 연결 문자열로 변경하세요.
