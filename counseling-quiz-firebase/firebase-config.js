// Firebase 프로젝트 설정값을 이 파일에 붙여넣으세요.
//
// 가져오는 방법:
// 1) https://console.firebase.google.com 에서 새 프로젝트를 만듭니다.
// 2) 프로젝트 설정(⚙️) > "내 앱" > 웹 앱(</>) 추가.
// 3) 발급된 firebaseConfig 객체를 아래 값에 그대로 붙여넣습니다.
//
// 참고: 이 값들(apiKey 포함)은 브라우저에 노출되어도 되는 "공개 식별자"입니다.
// 실제 접근 제어는 Firestore 보안 규칙(firestore.rules 참고)이 담당합니다.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
