// 화면 확인용 예시 데이터입니다. 이름은 모두 지어낸 것입니다.
// 3단계에서 같은 모양의 데이터를 Supabase에서 불러오도록 바꿉니다.
// 12/28~1/5 가운데 주말과 새해 첫날(1/1)을 뺀 6일
const days = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05'];
const periods = ['08:50', '09:45', '10:40', '11:35', '13:25', '14:20', '15:15']
  .map((start, i) => ({ no: i + 1, start }));
const classes = Array.from({ length: 12 }, (_, i) => i + 1);

const subjects = [
  ['국어', '김하늘'], ['수학', '이도윤'], ['영어', '박서정'], ['과학', '최은찬', '과학실'],
  ['사회', '정다온'], ['체육', '한지후', '체육관'], ['음악', '오유림', '음악실'], ['미술', '서가람', '미술실'],
];

const activities = [
  { id: 1, name: '직업인 특강', leader: '진로부', place: '강당' },
  { id: 2, name: '직업인 특강', leader: '진로부', place: '시청각실' },
  { id: 3, name: '진로 심리검사', leader: '담임', place: '각 교실' },
  { id: 4, name: '독서 토론', leader: '담임', place: '각 교실' },
  { id: 5, name: '동아리 발표', leader: '창체부', place: '체육관' },
];

const lessons = [];
const slots = [];
days.forEach((date, d) => classes.forEach((cls) => periods.forEach(({ no }) => {
  if (!(no === 6 && cls % 4 === 0)) {
    const [subject, teacher, place] = subjects[(cls * 3 + no + d * 2) % 8];
    lessons.push({ date, cls, period: no, subject, teacher, place: place || `2-${cls} 교실`, changed_on: null });
  }
  const put = (activity_id, changed_on = null) => slots.push({ date, cls, period: no, activity_id, changed_on });
  if (no === 5) {
    const moved = d === 0 && (cls === 3 || cls === 4);
    put(moved ? 2 : 1, moved ? date : null);
  } else if (no === 6 && (cls + d) % 2 === 0) put(5);
  else if (no === 2 && (cls + d) % 3 === 0) put(4);
  else if (no === 3 && (cls + d) % 3 === 1) put(3);
})));

export async function loadData() {
  // 실제 서버처럼 인터넷이 끊기면 실패합니다.
  if (!navigator.onLine) throw new Error('offline');
  return { days, periods, classes, lessons, activities, slots, updated_at: '2026-12-24T08:42:00+09:00', demo: true };
}
