import { loadData } from './demo-data.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  data: null,
  date: null,
  picked: false, // 날짜를 직접 골랐는지. 고르지 않았으면 자정에 다음 날로 넘어갑니다.
  cls: Number(params.get('class')) || 0, // 0 = 전체 학급
  tv: params.get('tv') === '1',
  offline: false,
};

// 글자는 항상 textContent로 넣어, 입력값이 화면 코드로 실행되지 않게 합니다.
function el(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids.filter((k) => k !== null && k !== undefined && k !== ''));
  return n;
}

const seoulDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const dayLabel = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}.${d}(${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};
const stamp = (iso) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
}).format(new Date(iso));

// 오늘이 행사일이면 오늘, 아니면 다가오는 첫 행사일, 모두 지났으면 마지막 날
function defaultDay(days) {
  const t = seoulDate();
  return days.find((d) => d >= t) || days[days.length - 1];
}

function cellsOf(data, date) {
  const map = new Map();
  const at = (r) => {
    const k = `${r.cls}-${r.period}`;
    if (!map.has(k)) map.set(k, {});
    return map.get(k);
  };
  const acts = new Map(data.activities.map((a) => [a.id, a]));
  data.lessons.filter((r) => r.date === date).forEach((r) => { at(r).lesson = r; });
  data.slots.filter((r) => r.date === date && acts.has(r.activity_id))
    .forEach((r) => { at(r).activity = { ...acts.get(r.activity_id), changed_on: r.changed_on }; });
  return map;
}

function strip(kind, name, who, place, changed) {
  return el('div', `strip ${kind}`,
    el('div', 'name',
      el('b', `tag ${kind}`, kind === 'g' ? '교과' : '꿈끼'),
      changed ? el('b', 'tag c', '당일 변경') : null,
      el('span', '', name)),
    el('div', 'info', who ? el('span', '', who) : null, place ? el('span', '', place) : null));
}

function cellBody(cell, date) {
  const { lesson: l, activity: a } = cell || {};
  return [
    l ? strip('g', l.subject, l.teacher, l.place, l.changed_on === date) : null,
    a ? strip('k', a.name, a.leader, a.place, a.changed_on === date) : null,
  ].filter(Boolean);
}

function allView(data, date) {
  const cells = cellsOf(data, date);
  const corner = el('th', '', '교시');
  corner.scope = 'col';
  const head = el('tr', '', corner, ...data.classes.map((c) => {
    const b = el('button', 'link', `2-${c}`);
    b.type = 'button';
    b.title = `2-${c} 시간표만 보기`;
    b.onclick = () => { state.cls = c; render(); };
    const th = el('th', '', b);
    th.scope = 'col';
    return th;
  }));
  const rows = data.periods.map((p) => {
    const th = el('th', '', el('b', '', `${p.no}교시`), el('small', '', p.start));
    th.scope = 'row';
    return el('tr', '', th, ...data.classes.map((c) => el('td', '', ...cellBody(cells.get(`${c}-${p.no}`), date))));
  });
  const wrap = el('div', 'wrap', el('table', '', el('thead', '', head), el('tbody', '', ...rows)));
  wrap.tabIndex = 0;
  wrap.setAttribute('aria-label', '전체 학급 시간표. 옆으로 밀어서 볼 수 있습니다.');
  return wrap;
}

function classView(data, date, cls) {
  const cells = cellsOf(data, date);
  return el('ol', 'list', ...data.periods.map((p) => {
    const body = cellBody(cells.get(`${cls}-${p.no}`), date);
    return el('li', '',
      el('div', 'when', el('b', '', `${p.no}교시`), el('small', '', p.start)),
      el('div', 'what', ...(body.length ? body : [el('span', 'none', '등록된 내용이 없습니다')])));
  }));
}

function chips(box, items, current, pick) {
  box.replaceChildren(...items.map(([value, label]) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(value === current));
    b.onclick = () => pick(value);
    return b;
  }));
}

function options(sel, items, current, pick) {
  sel.replaceChildren(...items.map(([value, label]) => new Option(label, value, false, value === current)));
  sel.onchange = () => pick(items[sel.selectedIndex][0]);
}

function render() {
  const { data } = state;
  $('offline').hidden = !state.offline;
  if (!data) {
    $('updated').textContent = state.offline ? '아직 시간표를 불러오지 못했습니다.' : '불러오는 중입니다.';
    return;
  }
  const today = seoulDate();
  if (!state.picked || !data.days.includes(state.date)) state.date = defaultDay(data.days);
  if (!data.classes.includes(state.cls)) state.cls = 0;
  if (!state.cls) state.tv = false;
  const { date, cls } = state;

  document.body.classList.toggle('tv', state.tv);
  $('title').textContent = cls ? `2학년 ${cls}반 · ${dayLabel(date)}` : '2학년 꿈끼 탐색주간 시간표';
  $('updated').textContent = `마지막 수정 ${stamp(data.updated_at)}${data.demo ? ' · 예시 데이터' : ''}`;
  $('tvBtn').hidden = !cls;
  $('tvBtn').textContent = state.tv ? 'TV 화면 끝내기' : 'TV 화면으로 보기';

  const dayItems = data.days.map((d) => [d, dayLabel(d) + (d === today ? ' 오늘' : '')]);
  const clsItems = [[0, '전체 학급'], ...data.classes.map((c) => [c, `2-${c}`])];
  const pickDay = (d) => { state.date = d; state.picked = d !== defaultDay(data.days); render(); };
  const pickCls = (c) => { state.cls = c; render(); };
  chips($('days'), dayItems, date, pickDay);
  chips($('classes'), clsItems, cls, pickCls);
  options($('daySel'), dayItems, date, pickDay);
  options($('classSel'), clsItems, cls, pickCls);

  $('note').hidden = data.days.includes(today);
  $('note').textContent = `오늘(${dayLabel(today)})은 탐색주간 날짜가 아닙니다. ${dayLabel(date)} 시간표를 보여 드립니다.`;

  // 새 내용으로 다시 그려도 보고 있던 위치를 유지합니다.
  const old = $('view').querySelector('.wrap');
  const pos = old && [old.scrollLeft, old.scrollTop];
  $('view').replaceChildren(cls ? classView(data, date, cls) : allView(data, date));
  const wrap = $('view').querySelector('.wrap');
  if (pos && wrap) wrap.scrollTo(...pos);

  const q = new URLSearchParams();
  if (cls) q.set('class', cls);
  if (state.tv) q.set('tv', '1');
  history.replaceState(null, '', q.size ? `?${q}` : location.pathname);
}

let retry;
async function refresh() {
  clearTimeout(retry);
  try {
    state.data = await loadData();
    state.offline = false;
  } catch {
    state.offline = true;
    retry = setTimeout(refresh, 10000);
  }
  render();
}

$('tvBtn').onclick = () => {
  state.tv = !state.tv;
  if (state.tv) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
  render();
};
addEventListener('offline', () => { state.offline = true; render(); });
addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// 켜 둔 TV가 자정이 지나면 새 날짜로 넘어가게 합니다.
let lastDay = seoulDate();
setInterval(() => {
  if (seoulDate() !== lastDay) { lastDay = seoulDate(); state.picked = false; render(); }
}, 30000);

refresh();
