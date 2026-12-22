# HAAH 서버 연결 안내 (Supabase)

> 2026년 12월 22일에 Supabase 프로젝트 `haah`(서울 리전)를 만들고 아래 1~4단계를 모두 마쳤어요.
> `supabase/schema.sql`이 바뀌면 SQL Editor에서 다시 실행하면 돼요.

"나의 창문 만들기"는 여러 기기에서 온기가 모여야 하기 때문에 데이터베이스가 필요해요.
아래 순서대로 한 번만 설정하면 돼요. 무료 플랜으로 충분해요.

서버를 연결하지 않아도 **입김 편지 보내기**(1:1 편지)는 지금처럼 동작해요. 이 경우 편지 내용이 링크 안에 담겨서 링크가 길어져요.
창문 기능은 서버를 연결하기 전까지 "데이터베이스 연결이 필요해요"라는 안내만 보여요.

---

## 1. Supabase 프로젝트 만들기

1. https://supabase.com 에 가입하고 **New project**를 눌러요.
2. 이름은 예를 들어 `haah`로 하고, Region은 **Northeast Asia (Seoul)**을 골라요.
3. Database Password는 아무 값이나 넣어요. 이 값은 앱에 쓰지 않아요.
4. 프로젝트가 준비될 때까지 1~2분 기다려요.

## 2. 데이터베이스 만들기

1. 왼쪽 메뉴에서 **SQL Editor** → **New query**를 눌러요.
2. 이 폴더의 `supabase/schema.sql` 파일 내용을 전부 복사해서 붙여넣어요.
3. **Run**을 눌러요. `Success. No rows returned`가 나오면 끝이에요.
   - 여러 번 실행해도 괜찮아요. 나중에 파일이 바뀌면 다시 실행하면 돼요.

## 3. 로그인 설정

창문 주인은 처음에 자동으로 익명 로그인되고, 원하면 이메일로 로그인해서 다른 기기에서도 창문을 열 수 있어요.

1. **Authentication** → **Sign In / Providers**(또는 **Providers**)로 가요.
2. **Allow anonymous sign-ins**를 켜고 저장해요.
   - 이걸 켜지 않으면 창문을 만들 때마다 이메일 로그인부터 해야 해요.
3. **Email** 제공자가 켜져 있는지 확인해요. 기본값으로 켜져 있어요.
4. **Authentication** → **URL Configuration**으로 가요.
   - **Site URL**: `https://staycalmplum.github.io/haah/`
   - **Redirect URLs**에도 같은 주소를 추가해요.
   - 이 설정이 있어야 로그인 메일의 링크를 눌렀을 때 HAAH로 돌아와요.
5. (선택, 무료 플랜에서는 SMTP를 연결해야 가능) 메일에 6자리 코드도 넣고 싶다면 **Authentication** → **Emails** → **Magic Link** 템플릿 본문에 `{{ .Token }}`을 추가해요.
   - 앱의 로그인 창에는 링크를 누르는 방법과 코드를 입력하는 방법이 둘 다 있어요.

> **이메일 발송 한도:** Supabase 기본 메일 발송기는 시간당 몇 통까지만 보낼 수 있어요.
> 실제로 많은 사람이 쓰기 시작하면 **Authentication** → **SMTP Settings**에서 Resend, SendGrid 같은 메일 서비스를 연결해 주세요.

## 4. 앱에 주소와 키 넣기

1. **Project Settings** → **API**(또는 **Data API** / **API Keys**)로 가요.
2. **Project URL**과 **anon public** 키를 복사해요.
3. `js/config.js`를 열고 두 값을 넣어요.

```js
window.HAAH_CONFIG = {
  supabaseUrl: 'https://abcdefghijklm.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi...',
  oauthProviders: []
};
```

- anon 키는 브라우저에 공개되도록 만들어진 키라서 넣어도 안전해요.
  모든 데이터는 데이터베이스 권한 규칙으로 보호돼요(아래 "보안" 참고).
- **service_role 키는 절대 넣지 마세요.**

## 5. 배포

`js/config.js`를 저장하고 GitHub에 올리면, 1~2분 뒤 `https://staycalmplum.github.io/haah/`에 반영돼요.

---

## (선택) 카카오 · Google 로그인

1. Supabase **Authentication** → **Providers**에서 Kakao(또는 Google)를 켜요.
   - 카카오는 Kakao Developers에서 앱을 만들고 REST API 키와 Client Secret을 넣어야 해요.
2. `js/config.js`에 `oauthProviders: ['kakao']`처럼 적으면 로그인 창에 "카카오로 계속하기" 버튼이 생겨요.

## 신고된 온기 확인하기 (운영자)

창문 주인이 신고하면 `haah_reports` 테이블에 쌓여요. 이 내용은 브라우저에서는 볼 수 없고 Supabase 대시보드에서만 볼 수 있어요.

SQL Editor에서 이렇게 확인하고 처리해요.

```sql
select * from haah_admin.report_queue;                         -- 신고 목록 (drawing은 손글씨 데이터)
delete from public.haah_warmths where id = '<warmth_id>';      -- 온기 삭제
update public.haah_reports set status = 'removed' where id = <신고 id>;
```

## 보안

- **직접 접근 차단:** 모든 테이블에 RLS가 켜져 있고 정책이 하나도 없어요. 브라우저는 테이블을 직접 읽거나 쓸 수 없고, 정해진 함수만 호출할 수 있어요.
- **비밀 창문:** 공개 시각 전에는 주인을 포함한 누구에게도 내용이 전달되지 않아요. 공개 여부는 **데이터베이스 서버 시각**(`now()`)으로 판단해서, 기기 시계를 바꿔도 미리 열 수 없어요. 공개된 뒤에도 내용은 창문 주인에게만 전달돼요.
- **관리 권한:** 창문 수정, 삭제, 받기 중단, 온기 삭제, 신고는 창문 주인 계정(`auth.uid()`)만 할 수 있어요.
- **기기 간 소유권:** 창문을 만든 기기에는 주인 키가 저장돼요. 로그인하면 그 키로 증명한 창문만 로그인한 계정으로 옮겨져요.
- **도배 방지와 크기 제한:**
  - IP당 10분에 8개, 같은 방문자는 한 창문에 3분에 3개, 한 창문에 1분에 30개까지 남길 수 있어요.
  - 창문당 온기는 최대 600개예요.
  - 손글씨 데이터는 48KB까지 받아요.
  - 한 사람이 만들 수 있는 창문은 시간당 6개, 전체 30개까지예요.
- **마이크:** 소리는 기기 안에서만 분석하고, 녹음하거나 전송하지 않아요.
