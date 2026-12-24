// 글자 인식 결과를 이미 아는 낱말(과목·교사 이름)에 맞춰 봅니다.
const SUBJECTS = ['국어', '수학', '영어', '과학', '사회', '역사', '도덕', '체육', '음악', '미술', '기가', '정보', '한문', '일본', '중국', '진로', '보건', '환경', '자율', '동아', '창체', 'SC',
  '국어A', '국어B', '수학A', '수학B', '영어A', '영어B', '과학A', '과학B', '사회A', '사회B', '체육A', '체육B'];
export const knownSubjects = (more) => [...new Set([...SUBJECTS, ...more])];

// 한글 인식기가 자주 헷갈리는 영문·기호
const ALIKE = { '&': 'A', 'ㅅ': 'A', 4: 'A', 8: 'B', 5: 'S', 6: 'C', '(': 'C', G: 'C', '^': '*', '”': '*', '"': '*', "'": '*' };
const parts = (t) => [...t].flatMap((c) => {
  const n = c.charCodeAt(0) - 0xac00;
  return n >= 0 && n < 11172 ? [`a${Math.floor(n / 588)}`, `b${Math.floor(n / 28) % 21}`, `c${n % 28}`] : [(ALIKE[c] || c).toUpperCase(), '', ''];
});
function distance(a, b) {
  let row = b.map((_, j) => j + 1);
  row.unshift(0);
  a.forEach((x, i) => {
    let diag = row[0];
    row[0] = i + 1;
    b.forEach((y, j) => { const up = row[j + 1]; row[j + 1] = Math.min(up + 1, row[j] + 1, diag + (x === y ? 0 : 1)); diag = up; });
  });
  return row[b.length];
}

/** 결과: { text, sure } sure가 false면 사람이 확인해야 합니다. */
export function matchWord(raw, known, seen = []) {
  const text = raw.replace(/[\s.,]+/g, '');
  // "국어A"만 쓰는 학교에서 "국어"로 읽혔다면 A를 놓쳤을 수 있습니다.
  if (known.includes(text)) return { text, sure: seen.includes(text) || !seen.some((k) => k.startsWith(text)) };
  const p = parts(text);
  const near = known.map((k) => ({ k, d: distance(p, parts(k)) })).sort((x, y) => x.d - y.d);
  // 글자 하나 안에서 자음·모음 두 개까지만 다르고, 그런 후보가 하나뿐일 때만 고칩니다.
  if (near[0] && near[0].d <= 2 && near[0].d < (near[1]?.d ?? 99)) return { text: near[0].k, sure: false };
  return { text, sure: false };
}

// "수(30일)" → 운영 날짜
export function dayFromTitle(t, days) {
  const m = /(\d{1,2})\s*일/.exec(t.replace(/\s+/g, ''));
  const hit = m ? days.filter((d) => Number(d.slice(8)) === Number(m[1])) : [];
  return hit.length === 1 ? hit[0] : null;
}
// "1(08:50)" → 1. 번호보다 시각을 먼저 믿습니다.
export function periodFromLabel(t, periods) {
  const digits = t.replace(/\D/g, '');
  const byTime = periods.find((p) => digits.length >= 4 && digits.endsWith(p.start.replace(':', '')));
  if (byTime) return byTime.no;
  const n = Number(/^\s*(\d)(?!\d)/.exec(t)?.[1]);
  return periods.some((p) => p.no === n) ? n : 0;
}
