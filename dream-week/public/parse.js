// 엑셀·컴시간 표를 붙여 넣은 글자를 칸 목록으로 바꿉니다.

// 엑셀에서 복사한 글자(탭 구분, 줄바꿈이 있는 칸은 따옴표로 감쌈)
export function parseTsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  const s = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === '\t' || c === '\n') {
      rows.at(-1).push(cell);
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

// "3반", "2-3", "2-3반", 엑셀이 날짜로 바꾼 "02월 03일" → 3
export function classNo(t) {
  const m = /^(?:2\s*[-학]\s*(?:년\s*)?)?(\d{1,2})\s*반?$/.exec(t) || /^0?2월\s*(\d{1,2})일$/.exec(t);
  return m ? Number(m[1]) : 0;
}
const strongClass = (t) => /반$/.test(t) || /^2\s*-\s*\d/.test(t) || /^0?2월\s*\d+일$/.test(t);
// "1", "1교시", "1(08:50)" → 1
export function periodNo(t) {
  const m = /^(\d)\s*(?:교시)?\s*(?:\(.*\))?$/.exec(t.replace(/\s+/g, ' ').trim());
  return m ? Number(m[1]) : 0;
}
export function findDate(t, days) {
  const m = /(?:\d{4}\D+)?(\d{1,2})\D+(\d{1,2})\D*$/.exec(t.trim());
  if (!m) return null;
  const tail = `-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return days.find((d) => d.endsWith(tail)) || null;
}

// 줄바꿈이나 "/"로 나누고, 없으면 띄어쓰기로 나눕니다: 이름, 사람, 장소
export function splitCell(t) {
  const by = /\n/.test(t) ? /\n+/ : /\//.test(t) ? /\// : /\s+/;
  const [name = '', who = '', ...rest] = t.trim().split(by).map((x) => x.trim()).filter(Boolean);
  return { name, who, place: rest.join(' ') };
}

const clean = (rows) => rows.map((r) => r.map((x) => String(x ?? '').trim()));

/**
 * 결과: { cells: [{ date, cls, period, name, who, place }], problems: [글] }
 * 빈 칸은 name이 ''인 채로 들어 있습니다.
 */
export function readTable(input, { days, classes, periods, date }) {
  let rows = clean(input);
  const problems = [];
  const cells = [];
  const okCls = (c) => classes.includes(c);
  const okPer = (p) => periods.includes(p);

  // 1) 목록형: 날짜 | 학급 | 교시 | 과목(활동명) | 교사(담당자) | 장소
  const headAt = rows.findIndex((r) => r.some((x) => /^(학급|반)$/.test(x)) && r.some((x) => /^교시$/.test(x)));
  if (headAt >= 0) {
    const h = rows[headAt];
    const col = (re) => h.findIndex((x) => re.test(x));
    const [cD, cC, cP, cN, cW, cL] = [/^(날짜|일자)$/, /^(학급|반)$/, /^교시$/, /^(과목|교과|활동명?|꿈끼\s*활동)$/, /^(교사|담당자?|선생님)$/, /^장소$/].map(col);
    if (cN < 0) return { cells, problems: ['"과목" 또는 "활동명" 제목이 있는 열을 찾지 못했습니다.'] };
    rows.slice(headAt + 1).forEach((r, i) => {
      const day = cD >= 0 ? findDate(r[cD] || '', days) : date;
      const cls = classNo(r[cC] || '');
      const period = periodNo(r[cP] || '');
      if (!day || !okCls(cls) || !okPer(period)) {
        problems.push(`${i + 1}번째 줄의 날짜·학급·교시를 알 수 없습니다: ${r.filter(Boolean).join(' ')}`);
        return;
      }
      cells.push({ date: day, cls, period, name: r[cN] || '', who: cW >= 0 ? r[cW] || '' : '', place: cL >= 0 ? r[cL] || '' : '' });
    });
    return unique(cells, problems);
  }

  // 2) 표 모양: 위쪽이 학급, 왼쪽이 교시 (컴시간과 같은 모양). 반대로 된 표는 돌려서 읽습니다.
  const heads = (rs) => rs.findIndex((r) => r.filter((x, i) => i > 0 && strongClass(x) && okCls(classNo(x))).length > 0);
  let top = heads(rows);
  if (top < 0) {
    const w = Math.max(...rows.map((r) => r.length), 0);
    const turned = Array.from({ length: w }, (_, c) => rows.map((r) => r[c] || ''));
    if (heads(turned) >= 0) { rows = turned; top = heads(rows); }
  }
  if (top < 0) top = rows.findIndex((r) => r.length > 2 && r.slice(1).every((x) => okCls(Number(x))));
  if (top < 0) return { cells, problems: ['학급 이름(1반, 2반 … 또는 2-1, 2-2 …)이 있는 제목 줄을 찾지 못했습니다. 제목 줄까지 함께 복사해 주세요.'] };

  const cols = rows[top].map((x, i) => (i === 0 ? 0 : classNo(x)));
  rows.slice(top + 1).forEach((r) => {
    const period = periodNo(r[0] || '');
    if (!okPer(period)) {
      if (r.slice(1).some(Boolean)) problems.push(`교시를 알 수 없는 줄을 건너뛰었습니다: ${r.filter(Boolean).slice(0, 4).join(' ')}`);
      return;
    }
    cols.forEach((cls, i) => { if (okCls(cls)) cells.push({ date, cls, period, ...splitCell(r[i] || '') }); });
  });
  return unique(cells, problems);
}

function unique(cells, problems) {
  const seen = new Map();
  cells.forEach((c) => {
    const k = `${c.date}|${c.cls}|${c.period}`;
    if (seen.has(k)) problems.push(`같은 칸이 두 번 나와 뒤의 내용을 씁니다: 2-${c.cls} ${c.period}교시`);
    seen.set(k, c);
  });
  const long = [...seen.values()].filter((c) => [c.name, c.who, c.place].some((x) => x.length > 60));
  long.forEach((c) => { problems.push(`글자가 너무 길어(60자 초과) 뺐습니다: 2-${c.cls} ${c.period}교시`); seen.delete(`${c.date}|${c.cls}|${c.period}`); });
  return { cells: [...seen.values()], problems };
}
