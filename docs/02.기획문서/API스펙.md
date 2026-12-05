기준: teeup-v2-reactnative @ 96a1183 (2026-12-05 현행화), 서버 동작은 teeup-v2-backend @ 0a75afa

# API 스펙 (앱이 호출하는 API)

**프로젝트명**: 티업링크(TeeupLink) 앱 — iOS·Android
**작성일**: 2026-12-05
**버전**: v1.0 (현행 구현 기준 신규 작성)
**입력**: 앱 `src/lib/api/api.js`·`apiClient.js`, 호출 화면(`app/`, `src/components`, `src/context`, `src/lib/handler`), 백엔드 `teeup-v2-backend/routers/`·`schemas/`

> **범위**: 앱 코드에서 **실제로 불리는** 엔드포인트만 적었습니다. `api.js` 에 정의만 돼 있고 아무 화면도 부르지 않는 함수는 뺐습니다(목록은 [기능명세서](기능명세서.md) 3장).
> 백오피스용 `/api/v1/admin/*`, 결제(`/payments`, `/plans`, `/subscriptions`) 는 앱이 부르지 않습니다.
> 각 행의 "서버" 열은 처리 함수의 위치(`routers/` 기준 파일:줄)입니다. 요청·응답 필드는 백엔드 Pydantic 스키마(`schemas/`) 에서 확인한 이름만 적었습니다.

---

## 1. 공통 사항

| 항목 | 내용 |
|------|------|
| Base URL | `{EXPO_PUBLIC_API_BASE_URL}` + `/api/{EXPO_PUBLIC_API_VERSION}` → 운영은 `/api/v1`. 값은 빌드 시 `app.config.js` 가 `extra.apiBaseUrl` 로 넣는다 |
| 운영 서버 | GCP Cloud Run `teeup-backend` (asia-northeast1) 한 컨테이너가 API 와 웹 정적 파일을 함께 서빙 (`golf/deploy/README.md`) |
| 형식 | JSON, UTF-8. 업로드만 multipart |
| 공통 헤더 | `Content-Type: application/json`, `X-Client-Type: ios|android|web`, `X-App-Version: {네이티브 버전}` |
| 인증 | 앱: `Authorization: Bearer {access_token}`. 웹: 쿠키(`credentials: include`), Authorization 헤더를 지운다 |
| 인증 불필요 | `auth:false` 로 부르는 것: `/auth/oauth/*`, `/auth/login`, `/auth/refresh`, `/auth/check-nickname`, `/terms/active/`, `/sido-list`, `/gungu-list`, `/app/version` |
| 목록 응답 | 엔드포인트마다 다르다. 주로 `PaginatedResponse { data, total, page, limit, total_pages }`. 예외: 공지 `{ notices, total, page, size, total_pages }`, 문의 `{ inquiries, … }`, FAQ `{ items, … }`, 알림·팀·약관은 배열 |
| ID | 클럽 경로의 `{club_id}` 는 숫자 id 또는 `display_id` 둘 다 받는다(`get_club` 등) |

### 1.1 오류 응답과 앱 처리

| HTTP | 본문 | 앱 처리 (`apiClient.js`) |
|------|------|--------------------------|
| 401 | `{ detail }` | `POST /auth/refresh` 1회 후 재시도. 실패하면 로그인 만료 |
| 403 | `{ detail: "Not authenticated" }` 또는 `detail.code = NOT_AUTHENTICATED` | 401 과 같이 처리 |
| 403 | `{ detail: { code: "TERMS_NOT_AGREED" } }` | `/terms-agree` 로 교체 이동, 예외를 던지지 않음 |
| 403 | `{ detail: { code: "PROFILE_NOT_COMPLETED", message, redirect } }` | 안내 후 `redirect`(기본 `/mypage/edit?profile_required=1`). 클럽 가입만 예외를 던져 화면이 모달로 처리 |
| 400·404·409·422 | `{ detail: string \| [{loc,msg}] \| {message} }` | `getErrorMessage` 로 문구 추출 후 화면에 표시 |

---

## 2. 엔드포인트

### 2.1 인증·계정 (`/auth`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| POST | `/auth/oauth/google/callback` | `authorizationCode`(네이티브 `serverAuthCode`), `codeVerifier?`, `redirectUri?`, `push_token?`, `token_type?`, `enabled?` | `access_token`, `refresh_token`, `user` | `authUtils.js` 로그인 | oauth.py:200 |
| POST | `/auth/oauth/apple/callback` | `identityToken`, `fullName?`, 푸시 필드 | 위와 같음 | `authUtils.js` (iOS) | oauth.py:418 |
| POST | `/auth/login` | `email`, `password` | `LoginResponse { access_token, refresh_token, token_type, expires_in, user }` | `reviewer-login.js` | auth.py:448 |
| POST | `/auth/refresh` | `{ refresh_token }` (웹은 본문 없이 쿠키) | `TokenResponse { access_token, refresh_token, expires_in, … , user }` | `apiClient.js`, `AuthContext.js` | auth.py:763 |
| GET | `/auth/me` | - | 현재 사용자 정보 | `AuthContext.js` | auth.py:396 |
| POST | `/auth/logout` | `{ refresh_token }` | 메시지 | `AuthContext.js` | auth.py:686 |
| POST | `/auth/push-token` | `push_token`, `token_type: "FCM"`, `enabled` | `MessageResponse` | `_layout.js`(로그인 후 등록), 로그아웃(해제) | auth.py:730 |
| GET | `/auth/check-nickname` | `nickname` | `{ is_available, is_valid, message }` (영문·한글·숫자 2~20자) | `mypage/edit.js` | auth.py:583 |
| DELETE | `/auth/withdraw` | - | 메시지 | `mypage/withdraw.js` | auth.py:645 |

### 2.2 앱 버전·약관·지역

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| GET | `/app/version` | `platform=ios\|android`, `version` | `{ platform, current_version, minimum_version, latest_version, store_url, store_web_url, update_required, message }`. 값은 환경변수 `APP_MIN_VERSION_*`, `APP_LATEST_VERSION_*`, `APP_STORE_URL_*`, `APP_STORE_WEB_URL_*`, `APP_UPDATE_MESSAGE` | `ForceUpdateGate.js` | app_version.py:57 |
| GET | `/terms/active/` | `type_filter=TERMS_OF_SERVICE\|PRIVACY_POLICY\|PRIVACY_COLLECTION\|MARKETING_OPT_IN` | `TermsResponse[]` (앱은 첫 항목 사용) | `terms.js`, `terms-agree.js` | terms.py:273 |
| POST | `/terms/agreements/bulk` | `terms_ids[]`, `agreed_at?`, `ip_address?`, `user_agent?` | `{ agreements[], all_required_agreed }` | `terms-agree.js` | terms.py:433 |
| GET | `/sido-list` | - | 시/도 목록 | 클럽 목록·등록·상세 | region.py:10 |
| GET | `/gungu-list` | `sido_code` | 시/군/구 목록 | 클럽 목록·등록·상세 | region.py:15 |

### 2.3 사용자 (`/users`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| GET | `/users/profile` | - | `UserResponse` | 마이 개요·수정·기록, 라운딩 생성, 모임 상세 | users.py:497 |
| PUT | `/users/me` | `realname`, `nickname`, `phone_number`, `birthdate`, `gender`, `average_score_init`, `handicap_init`, 약관 필드 등(`UserUpdate`) | `UserResponse` | `mypage/edit.js`, 모임 참가 모달 | users.py:75 |
| GET | `/users/{user_id}/handicap` | - | `HandicapResponse { handicap, average_score, initial_handicap, calculated_handicap, handicap_update_method, … }` | 마이, 모임 상세 | users.py:1093 |
| PUT | `/users/{user_id}/handicap` | `average_score`, `initial_handicap` | 메시지 (본인 또는 관리자) | 모임 참가 모달 | users.py:1140 |
| GET | `/users/my-meetings` | `page`, `limit`, `status_filter`, `meeting_type_filter`, `start_date`, `end_date` | `PaginatedResponse` | 홈, 내 모임, 마이 참여내역 | users.py:593 |
| GET | `/users/me/rounding-meetings` | `score_status=all\|missing\|completed`, `page`, `limit` | `RoundingMeetingsResponse { data, total, … }` (항목에 `has_hole_scores` 등) | 마이 기록, 참가 전 미입력 확인 | users.py:1662 |
| GET | `/users/me/rounding-stats` | - | `{ total_games, average_score, recent_5_avg, best_score, worst_score, current_handicap, initial_handicap }` | 마이 기록 | users.py:1763 |
| GET | `/users/notifications` | `page`, `limit`, `status_filter=UNREAD\|READ`, `type_filter` | `NotificationResponse[]` | 마이 알림 | users.py:745 |
| PUT | `/users/notifications/{id}/read` | - | 메시지 | 마이 알림 | users.py:814 |
| PUT | `/users/notifications/read-all` | - | 메시지 | 마이 알림 | users.py:894 |
| DELETE | `/users/notifications/{id}` | - | 메시지 | 마이 알림 | users.py:856 |

### 2.4 클럽 (`/clubs`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| GET | `/clubs/` | `page`, `limit`, `status_filter`(ACTIVE\|INACTIVE), `sido_code`, `gungu_codes[]`, `search`(클럽명·설명·활동지역 부분 일치) | `{ data, total, page, limit, total_pages }` | 클럽 찾아보기 | clubs/base.py:147 |
| GET | `/clubs/my` | `page`, `limit`, `status_filter`(앱은 `PENDING` 사용) | 위와 같은 형식, 항목에 `membership_status` | 내 클럽, 가입 신청 내역, 모임 생성, 마이 개요 | clubs/base.py:260 |
| POST | `/clubs/register` | `ClubCreate { name, type, description, sido_code, gungu_codes[], member_count, contact_info, representative_name, additional_info }` | `ClubResponse` (즉시 활성, 생성자 리더) | 클럽 만들기 | clubs/base.py:48 |
| GET | `/clubs/{club_id}` | - | `ClubResponse` | 클럽 상세·관리 화면들 | clubs/base.py:353 |
| PUT | `/clubs/{club_id}` | `ClubUpdate` 중 앱은 `settlement_enabled` 만 | `ClubResponse` (리더/매니저) | 모임 설정 | clubs/base.py:465 |
| GET | `/clubs/{club_id}/membership` | - | `{ id, club_id, user_id, role, status, joined_at }` | 클럽 상세, 멤버 | clubs/members.py:81 |
| POST | `/clubs/{club_id}/join` | - | 메시지 (프로필 미완성 시 403) | 클럽 상세 | clubs/members.py:553 |
| GET | `/clubs/{club_id}/members` | `page`, `limit`, `all_members`(대기 포함) | dict(목록·페이지) | 멤버 목록 | clubs/members.py:345 |
| GET | `/clubs/{club_id}/members/{user_id}/record-summary` | - | `{ handicap, average_score, recent_rounds_count, rounding_history[] }` (가입자만) | 멤버 [기록보기] | clubs/members.py:114 |
| POST | `/clubs/{club_id}/members/{user_id}/approve` | - | 메시지 (리더/매니저) | 멤버 관리 | clubs/members.py:758 |
| POST | `/clubs/{club_id}/members/{user_id}/reject` | (본문 선택) | 메시지 | 멤버 관리 | clubs/members.py:873 |
| PUT | `/clubs/{club_id}/members/{user_id}/role` | `{ role: MEMBER\|MANAGER }` | 메시지 | 멤버 권한 관리 | clubs/members.py:977 |
| GET | `/clubs/members/search` | `name`, `limit`(기본 100) | 내 클럽들의 구성원 | 라운딩 생성 참가자 선택 | clubs/members.py:244 |
| GET | `/clubs/{club_id}/notices` | `page`, `limit` | `PaginatedResponse` | 클럽 공지 목록 | clubs/notices.py:16 |
| GET | `/clubs/{club_id}/notices/{notice_id}` | - | `ClubNoticeResponse` | 공지 상세·수정 | clubs/notices.py:253 |
| POST | `/clubs/{club_id}/notices` | `title`, `content`, `is_important`, `is_private` | `ClubNoticeResponse` (리더/매니저) | 공지 작성 | clubs/notices.py:125 |
| PUT | `/clubs/{club_id}/notices/{notice_id}` | 위와 같음 | `ClubNoticeResponse` (작성자) | 공지 수정 | clubs/notices.py:350 |
| DELETE | `/clubs/{club_id}/notices/{notice_id}` | - | 메시지 (작성자) | 공지 상세 | clubs/notices.py:445 |
| GET | `/clubs/{club_id}/regulations/categories` | - | `RegulationCategoryResponse[]` | 규정 목록·작성 | clubs/regulations.py:104 |
| POST | `/clubs/{club_id}/regulations/categories` | `name`, `description`, `order` | 카테고리 | 규정 목록 | clubs/regulations.py:24 |
| PUT | `/clubs/{club_id}/regulations/categories/{category_id}` | 위와 같음 | 카테고리 | 규정 목록 | clubs/regulations.py:198 |
| DELETE | `/clubs/{club_id}/regulations/categories/{category_id}` | - | 메시지 | 규정 목록 | clubs/regulations.py:291 |
| GET | `/clubs/{club_id}/regulations/list` | `page`, `limit`(≤100) | `PaginatedResponse[ClubRegulationResponse]` | 규정 목록 | clubs/regulations.py:472 |
| GET | `/clubs/{club_id}/regulations/{regulation_id}` | - | `ClubRegulationResponse` | 규정 상세·수정 | clubs/regulations.py:743 |
| POST | `/clubs/{club_id}/regulations` | `category_id`, `title`, `content`, `status` | `ClubRegulationResponse` | 규정 작성 | clubs/regulations.py:639 |
| PUT | `/clubs/{club_id}/regulations/{regulation_id}` | 위와 같음 | `ClubRegulationResponse` | 규정 수정 | clubs/regulations.py:825 |
| DELETE | `/clubs/{club_id}/regulations/{regulation_id}` | - | 메시지 | 규정 상세 | clubs/regulations.py:944 |
| GET | `/clubs/{club_id}/fees` | - | `ClubFeeResponse[]` (멤버만) | 회비 | clubs/fees.py:217 |
| GET | `/clubs/{club_id}/fees/{fee_id}` | - | `ClubFeeResponse` | 회비 수정 | clubs/fees.py:302 |
| POST | `/clubs/{club_id}/fees` | `name`, `amount`, `cycle`(MONTHLY 등), `description`, `is_active` | `ClubFeeResponse` | 회비 등록 | clubs/fees.py:378 |
| PUT | `/clubs/{club_id}/fees/{fee_id}` | 위와 같음 | `ClubFeeResponse` | 회비 수정 | clubs/fees.py:480 |
| DELETE | `/clubs/{club_id}/fees/{fee_id}` | - | 메시지 | 회비 수정 | clubs/fees.py:605 |
| GET | `/clubs/{club_id}/stats` | `period=daily\|weekly\|monthly`, `days`(7~365, 기본 90), `start_date`, `end_date` | 기간별 집계 | 클럽 통계 | clubs/stats.py:59 |

### 2.5 모임 공통 (`/meetings`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| GET | `/meetings/` | `list_type=rounding\|social\|participating`, `status_group`, `search`, `start_date`, `end_date`, `page`, `limit`(기본 10) | `PaginatedResponse` | 모임 목록 | meetings/base.py:422 |
| GET | `/meetings/{id}/application-status` | - | 참가 현황 (리더/매니저) | 모임 상세 | meetings/workflow.py:384 |
| POST | `/meetings/{id}/close-application` | - | 조기 마감 | 모임 상세 | meetings/workflow.py:296 |
| POST | `/meetings/{id}/teams/auto-formation` | `formation_mode`(6종), `team_size`(2~4), `preferences?`, `guests?` | `TeamFormationResponse { teams[], total_teams, unassigned_participants[], formation_summary }` | 팀 편성 모달 | meetings/workflow.py:488 |
| POST | `/meetings/{id}/teams/confirm` | - | 편성 확정 | 미리보기 [확정] | meetings/workflow.py:650 |
| POST | `/meetings/{id}/start-rounding` | - | 진행 시작 | 모임 상세 | meetings/workflow.py:768 |
| POST | `/meetings/{id}/complete-rounding` | - | 라운딩 종료 | 모임 상세, 간편 점수 모달 | meetings/workflow.py:809 |
| POST | `/meetings/{id}/complete` | - | 모임 완료 체크 | 모임 상세(소셜) | meetings/workflow.py:876 |
| POST | `/meetings/{id}/cancel` | `{ reason }` | 메시지 (모임 매니저) | 라운딩 취소 | meetings/base.py:1062 |
| POST | `/meetings/{id}/guests` | `name`, `birthdate`, `gender`, `average_score`, `handicap` | 게스트 참가자 | 게스트 추가 | meetings/participants.py:76 ※ |
| GET | `/meetings/{id}/guests` | - | 게스트 참가자 목록 | 모임 상세 | meetings/participants.py:32 |
| POST | `/meetings/{id}/participants/{pid}/simple-score` | `{ gross_score }` | `{ message, score_history_id, updated_handicap }` (라운딩 종료 후) | 간편 점수 모달 | meetings/scores.py:898 |
| PUT | `/meetings/{id}/participants/{pid}/simple-score` | `{ gross_score }` | 위와 같음 | 간편 점수 모달 | meetings/scores.py:1019 |
| GET | `/meetings/{id}/settlement` | - | 정산 내역 | 정산 탭·보기 모달 | meetings/settlement.py:946 |
| GET | `/meetings/{id}/settlement/my` | - | 내가 낼 금액 | 내 정산 | meetings/settlement.py:1028 |
| POST | `/meetings/{id}/settlement/rounding` | dict(항목·참가자) | 정산 생성 | `SettlementManager.js` | meetings/settlement.py:186 |
| PUT | `/meetings/{id}/settlement/rounding` | dict | 기존 정산 삭제 후 재생성 | 위와 같음 | meetings/settlement.py:517 |
| POST | `/meetings/{id}/settlement/social` | dict | 정산 생성 | 위와 같음 | meetings/settlement.py:551 |
| PUT | `/meetings/{id}/settlement/social` | dict | 삭제 후 재생성 | 위와 같음 | meetings/settlement.py:743 |
| POST | `/meetings/{id}/settlement/confirm` | - | 정산 확정 | 모임 상세 | meetings/workflow.py:971 |
| PATCH | `/meetings/{id}/expenses/{eid}/participants/mark-paid` | 납부 처리할 참가자 | 납부 완료 표시 | `SettlementManager.js` | meetings/expenses.py:544 |

※ `POST /meetings/{id}/guests` 는 `participants.py:76` 과 `workflow.py:226` 두 곳에 정의돼 있다. `main.py` 가 participants 라우터를 먼저 등록하므로 participants 쪽이 처리한다.

### 2.6 라운딩 (`/rounds`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| POST | `/rounds/` | `RoundingMeetingCreate { club_id, name, description, location, meeting_time, application_deadline, tee_times, max_participants, meeting_type, meeting_subtype, course_name, hole_count, reservation_name, green_fee, caddy_fee, cart_fee, total_cost, settlement_method, team_formation_mode, team_size, is_private, selected_participants, selected_guests }` | `MeetingResponse` (리더/매니저) | 라운딩 만들기 | types/rounds.py:187 |
| GET | `/rounds/{id}` | - | `MeetingResponse` | 상세, 수정, 통계 | types/rounds.py:370 |
| PUT | `/rounds/{id}` | `MeetingUpdate` | `MeetingResponse` | 라운딩 수정 | types/rounds.py:450 |
| POST | `/rounds/{id}/join` | - | 참가 | 모임 상세 | types/rounds.py:582 |
| DELETE | `/rounds/{id}/leave` | - | 참가 취소 | 모임 상세 | types/rounds.py:644 |
| GET | `/rounds/{id}/participants` | - | 참가자 목록 | 상세, 통계, 경비, 기록 | types/rounds.py:674 |
| GET | `/rounds/{id}/teams` | - | `TeamResponse[]` | 상세, 통계 | types/rounds.py:868 |
| PUT | `/rounds/{id}/teams` | `TeamBulkUpdateRequest { teams[] }` | `TeamResponse[]` (전체 저장) | 팀 편성 수정 | types/rounds.py:1027 |
| GET | `/rounds/{id}/participants/{pid}/scores` | `page`, `limit`(기본 18) | `ScoreListResponse { scores[], total, … }` | 점수 입력 | meetings/scores.py:620 |
| GET | `/rounds/{id}/participants/{pid}/scores/stats` | - | `ScoreStats { total_strokes, total_par, total_score_to_par, birdies, pars, bogeys, … }` | 점수 입력 | meetings/scores.py:675 |
| POST | `/rounds/{id}/participants/{pid}/scores` | `hole_number`(1~18), `strokes`, `par`(3~6), `score_to_par?` | `ScoreResponse` | 점수 입력 | meetings/scores.py:712 |
| PUT | `/rounds/{id}/participants/{pid}/scores/{sid}` | 위와 같음 | `ScoreResponse` | 점수 입력 | meetings/scores.py:771 |
| DELETE | `/rounds/{id}/participants/{pid}/scores/{sid}` | - | 메시지 | 점수 입력 | meetings/scores.py:851 |
| GET | `/rounds/{id}/expenses` | (params) | `ExpenseListResponse` | 모임 정산(경비) | meetings/expenses.py:116 ※ |
| POST | `/rounds/{id}/expenses` | `ExpenseCreate { title, description, amount, total_participants, participant_ids[], extra_payer_id, notes }` | `ExpenseResponse { amount_per_person, participants[], settlement_type, … }` | 위와 같음 | meetings/expenses.py:164 ※ |
| PUT | `/rounds/{id}/expenses/{eid}` | 위와 같음 | `ExpenseResponse` | 위와 같음 | meetings/expenses.py:319 ※ |
| DELETE | `/rounds/{id}/expenses/{eid}` | - | 메시지 | 위와 같음 | meetings/expenses.py:414 ※ |

※ 경비 처리기는 `/meetings/{id}/expenses` 와 `/rounds/{id}/expenses` 두 접두사에 같은 것을 붙인다(`rounds_expenses_router`, backend 545eaac "앱이 호출하는 /rounds/{id}/expenses 경로 추가").

### 2.7 소셜 (`/socials`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| POST | `/socials/` | `SocialMeetingCreate { club_id, name, description, type(CASUAL\|DINNER\|EVENT), meeting_time, application_deadline, max_participants, venue_name, social_cost, settlement_method, social_notes }` | `MeetingResponse` | 소셜 만들기 | types/socials.py:173 |
| GET | `/socials/{id}` | - | `MeetingResponse` | 상세, 수정 | types/socials.py:282 |
| PUT | `/socials/{id}` | `MeetingUpdate` | `MeetingResponse` | 소셜 수정 | types/socials.py:337 |
| POST | `/socials/{id}/join` | `{}` | 참가 | 모임 상세 | types/socials.py:553 |
| DELETE | `/socials/{id}/leave` | - | 참가 취소 | 모임 상세 | types/socials.py:648 |
| GET | `/socials/{id}/participants` | - | 참가자 목록 | 모임 상세 | types/socials.py:458 |
| POST | `/socials/{id}/cancel` | 본문 `{ reason }` (쿼리 `reason` 도 호환) | 취소 | 모임 상세 | types/socials.py (현행화 메모 1) |

### 2.8 신고·차단 (`/moderation`)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| POST | `/moderation/reports` | `target_type`(CLUB\|MEETING\|CLUB_NOTICE\|REGULATION\|USER), `target_id`, `reason`(SPAM\|ABUSE\|INAPPROPRIATE\|FRAUD\|PRIVACY\|OTHER), `description?`(≤2000) | `ContentReportResponse { id, status, … }` | `ReportModal.js` | moderation.py:48 |
| GET | `/moderation/blocks` | - | `{ blocked_user_ids[], blocked_users[] }` | `BlockContext.js` | moderation.py:93 |
| POST | `/moderation/blocks/{user_id}` | - | 메시지 (멱등) | `BlockContext.js` | moderation.py:110 |
| DELETE | `/moderation/blocks/{user_id}` | - | 메시지 | 차단 관리 | moderation.py:138 |

### 2.9 고객지원 (공지·FAQ·문의)

| Method | 경로 | 주요 요청 | 응답 요지 | 앱 호출 위치 | 서버 |
|--------|------|-----------|-----------|--------------|------|
| GET | `/notices/` | `page`, `size`(기본 20), `type`, `is_important`, `search` | `{ notices[], total, page, size, total_pages }` | 공지사항 | notices.py:17 |
| GET | `/notices/{id}` | - | `NoticeResponse` | 공지 상세 | notices.py:112 |
| GET | `/faq` | `page`, `limit`(기본 5), `search`, `category_id` | `{ items[], total, page, limit, total_pages }` (공개 항목만) | FAQ | faq.py:37 |
| GET | `/inquiries/` | (params) | `{ inquiries[], total, page, size, total_pages }` | 1:1 문의 목록 | inquiries.py:21 |
| POST | `/inquiries/` | `title`, `content`, `type` | `InquiryResponseSchema` | 문의 작성 | inquiries.py:56 |
| GET | `/inquiries/{id}` | - | `InquiryDetailResponse` (본인 문의만) | 문의 상세 | inquiries.py:105 |

---

## 3. 현행화 메모 (앱과 서버가 어긋난 곳)

1. ~~**`POST /socials/{id}/cancel`**: 서버는 `reason` 을 쿼리로만 받아 앱 호출이 422.~~ **2026-12-05 고침** (BE `fix/social-cancel-reason-body`): 본문 우선, 쿼리 호환, 없으면 기본 사유.
2. ~~**`GET /rounds/{id}/score-stats`**: 앱이 부르지만 백엔드에 없는 경로.~~ **2026-12-05 고침**: 앱이 더는 부르지 않는다. 통계는 참가자 점수로 계산한다.
3. ~~**`GET /clubs/?search=`**: 서버가 `search` 를 받지 않았다.~~ **2026-12-05 고침**: 클럽명·설명·활동지역 부분 일치로 거른다.
4. ~~**클럽 상태 `SUSPENDED`**: 앱의 "정지" 필터 값이지만 `ClubStatus` 에 없다.~~ **2026-12-05 고침**: 앱 필터를 "비공개"(`INACTIVE`)로 바꿨다.
5. ~~연결 화면이 없는 `GET /clubs/{id}/activities`, `GET /clubs/applications/{id}`~~ **2026-12-05 고침**: 두 화면과 `/clubs/applications*`·활동 CRUD·`/clubs/{id}/upload` 함수를 앱에서 지웠다.
6. 응답 형식이 엔드포인트마다 다르다(`data`/`items`/`notices`/`inquiries`, `limit`/`size`). 앱은 `src/lib/util/responseUtils.js`(`extractData`, `extractList`)와 `clubUtils.js` `normalizePaginatedResponse` 로 흡수한다. 백오피스 쪽 admin API 정규화(backend #46)는 앱 API 에 적용되지 않았다.

---

## 4. 변경 이력

앱(`src/lib/api/api.js`)과 관련 백엔드 라우터의 git 이력에서 확인한 것만 적었습니다. `#번호` 는 커밋 제목에 붙은 PR 번호이며, 앱(RN)과 백엔드(BE) 저장소를 구분해 적었습니다.

| 날짜 | 커밋/PR | 내용 |
|------|---------|------|
| 2026-01-20 | RN 96eb7e3 (RUN-39) | Google OAuth 를 POST `/auth/oauth/google/callback` 하나로 통합 |
| 2026-02-02 | RN f891c27, #7 (RUN-53) | 403 `TERMS_NOT_AGREED` 처리 |
| 2026-02-12 | RN #18, #19 | 알림 API, 클럽 공지·규정·회비 API 연결 |
| 2026-02-21 | RN fb1f32e, #23 | 내 참여 모임(`list_type=participating`) |
| 2026-03-03 | RN 2b7069d, #26 | 문의 307 리다이렉트로 로그인 풀리던 문제 수정 |
| 2026-03-05 | RN c75108c | 모임 목록을 `GET /meetings/` 단일 조회로 |
| 2026-04-04 | RN 29efa20 | 팀 편성 저장을 `PUT /rounds/{id}/teams` 로 |
| 2026-05-26 | RN dc35a11 | `POST /auth/login` (심사용) 연결 |
| 2026-09-08 | RN 48e5d13, 3a364ea | Apple 로그인 `POST /auth/oauth/apple/callback`, 푸시 토큰 |
| 2026-09-14 | RN 00c0668 / BE c852e35 | `/moderation/*` 신고·차단 |
| 2026-10-24 | RN 3c0cfdc | 끝 슬래시 없이 부르던 경로 4곳 수정 |
| 2026-10-24 | BE 545eaac | `/rounds/{id}/expenses` 별칭 경로 추가 |
| 2026-11-14 | RN 379ce9b (PR #42) / BE 2dd3fc3 | `GET /app/version` 강제 업데이트 |
| 2026-12-05 | (커밋 전) | 이 문서 신규 작성 |
| 2026-12-05 | BE f8137fc·4f1d1ee, RN 7bfe6ab 외 | 소셜 취소 본문 수용, 클럽 검색 지원, 없는 경로 호출 제거, 정지 필터 정리 |
