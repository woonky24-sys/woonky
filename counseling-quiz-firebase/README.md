# 심리상담 퀴즈랩 (Firebase 연동판)

Beck 인지치료 · 강화계획 · 방어기제 · 상담이론 4문항 퀴즈를 풀고, **Firebase Firestore**를
통해 모든 참여자의 결과를 실시간으로 공유받는 정적 웹앱입니다. Claude 계정 여부와
무관하게, 링크에 접속할 수 있는 누구나 참여하고 결과를 볼 수 있습니다.

## 구성 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 퀴즈 화면 + 대시보드 마크업 |
| `style.css` | 디자인 |
| `app.js` | 채점 로직, PIN 잠금, Firestore 읽기/쓰기 |
| `firebase-config.js` | **여기에 본인 Firebase 프로젝트 설정을 입력** |
| `firestore.rules` | Firebase 콘솔에 붙여넣을 보안 규칙 |
| `firebase.json` | `firebase deploy`용 호스팅 설정 |

## 1. Firebase 프로젝트 만들기

1. https://console.firebase.google.com 접속 → "프로젝트 추가"로 새 프로젝트 생성.
2. 왼쪽 메뉴 **빌드 > Firestore Database** → "데이터베이스 만들기" → 위치 선택 후 생성
   (테스트 모드/프로덕션 모드 중 아무거나 선택해도 되며, 규칙은 3단계에서 교체합니다).
3. 프로젝트 개요 옆 **⚙️ 프로젝트 설정 > 내 앱** → `</>`(웹 앱) 아이콘 클릭 → 앱 이름 입력 후 등록.
4. 화면에 나오는 `firebaseConfig` 객체를 통째로 복사합니다.

## 2. 설정값 입력

`firebase-config.js` 파일을 열어 복사해 둔 값으로 아래 항목을 교체하세요.

```js
export const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```

> `apiKey`를 포함한 이 값들은 브라우저에 노출되어도 되는 공개 식별자입니다.
> 실제 접근 제어는 3단계의 Firestore 보안 규칙이 담당합니다.

## 3. 보안 규칙 적용

Firebase 콘솔 → Firestore Database → **규칙(Rules)** 탭에서 `firestore.rules`
파일의 내용을 그대로 붙여넣고 게시하세요.

- 누구나 새 결과를 **제출(생성)**할 수 있지만 기존 문서를 **수정/삭제**할 수는 없습니다.
- 대시보드 조회를 위해 컬렉션 **읽기**는 열려 있습니다.
- 대시보드 화면의 4자리 비밀번호(`1590`)는 **화면 잠금**이며, Firestore 자체에
  대한 서버 단 인증은 아닙니다. 프로젝트 설정값을 알아낸 사람이 Firestore를
  직접 조회하는 것까지 막으려면 Firebase Authentication과 `request.auth` 검사를
  규칙에 추가해야 합니다(추가 작업 필요 시 말씀해 주세요).

## 4. 로컬 확인

정적 파일이므로 아무 로컬 서버로 열어도 됩니다 (module script라 `file://`
직접 열기는 브라우저가 막을 수 있으니 간단한 서버를 권장):

```bash
cd counseling-quiz-firebase
python3 -m http.server 8080
# http://localhost:8080 접속
```

## 5. 배포 (Firebase Hosting 예시)

```bash
npm install -g firebase-tools   # 최초 1회
firebase login
cd counseling-quiz-firebase
firebase init hosting           # 기존 firebase.json 사용, 기존 index.html 덮어쓰지 않기
firebase deploy
```

배포가 끝나면 `https://<프로젝트ID>.web.app` 주소로 누구나 접속해
퀴즈를 풀고, 관리자는 "결과 대시보드" 탭에서 `1590`을 입력해
전체 결과를 확인할 수 있습니다.

## 등급 기준

| 정답 수 | 등급 |
|---|---|
| 4/4 | S · 인지행동의 대가 🧠✨ |
| 3/4 | A · 통찰력 있는 수련생 🎓 |
| 2/4 | B · 성장 중인 새싹 상담사 🌱 |
| 1/4 | C · 복습이 필요한 시점 📚 |
| 0/4 | D · 자유연상 중 🌀 |
