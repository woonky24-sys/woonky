import { loadData, watch } from './data.js';
import { $, button, cellBody, chips, dayLabel, el, indexCells, seoulDate, stamp } from './util.js';

const params = new URLSearchParams(location.search);
export const state = {
  data: null,
  cells: new Map(),
  date: null,
  picked: false, // 날짜를 직접 골랐는지. 고르지 않았으면 자정에 다음 날로 넘어갑니다.
  cls: Number(params.get('class')) || 0, // 0 = 전체 학급
  tv: params.get('tv') === '1',
  offline: false,
  live: false,
  admin: null, // 관리자 모드일 때 관리자 화면 모듈
};

// 오늘이 행사일이면 오늘, 아니면 다가오는 첫 행사일, 모두 지났으면 마지막 날
function defaultDay(days) {
  const t = seoulDate();
  return days.find((d) => d >= t) || days[days.length - 1];
}

// cellFor를 주면 칸을 직접 그립니다(관리자 화면).
export function gridView(classes, headFor, cellFor) {
  const { data } = state;
  const head = el('tr', null, el('th', { scope: 'col' }, '교시'), classes.map((c) => el('th', { scope: 'col' }, headFor(c))));
  const rows = data.periods.map((p) => el('tr', null,
    el('th', { scope: 'row' }, el('b', null, `${p.no}교시`), el('small', null, p.start)),
    classes.map((c) => el('td', null, cellFor(c, p.no)))));
  return el('div', { className: 'wrap', tabIndex: 0, role: 'region', 'aria-label': '전체 학급 시간표. 옆으로 밀어서 볼 수 있습니다.' },
    el('table', null, el('thead', null, head), el('tbody', null, rows)));
}

function allView(date) {
  return gridView(state.data.classes,
    (c) => { const b = button(`2-${c}`, () => { state.cls = c; render(); }, 'link'); b.title = `2-${c} 시간표만 보기`; return b; },
    (c, p) => cellBody(state.cells.get(`${date}|${c}|${p}`), date));
}

function classView(date, cls) {
  return el('ol', 'list', state.data.periods.map((p) => {
    const body = cellBody(state.cells.get(`${date}|${cls}|${p.no}`), date);
    return el('li', null,
      el('div', 'when', el('b', null, `${p.no}교시`), el('small', null, p.start)),
      el('div', 'what', body.length ? body : el('span', 'none', '등록된 내용이 없습니다')));
  }));
}

function options(sel, items, current, pick) {
  sel.replaceChildren(...items.map(([value, label]) => new Option(label, value, false, value === current)));
  sel.onchange = () => pick(items[sel.selectedIndex][0]);
}

// 새 내용으로 다시 그려도 보고 있던 위치를 유지합니다.
export function swapView(box, node) {
  const old = box.querySelector('.wrap');
  const pos = old && [old.scrollLeft, old.scrollTop];
  box.replaceChildren(node);
  const wrap = box.querySelector('.wrap');
  if (pos && wrap) wrap.scrollTo(...pos);
}

export function render() {
  const { data } = state;
  $('offline').hidden = !state.offline;
  if (!data) {
    $('updated').textContent = state.offline ? '아직 시간표를 불러오지 못했습니다.' : '불러오는 중입니다.';
    return;
  }
  const today = seoulDate();
  if (!state.picked || !data.days.includes(state.date)) state.date = defaultDay(data.days);
  if (!data.classes.includes(state.cls)) state.cls = 0;
  if (!state.cls || state.admin) state.tv = false;
  const { date, cls } = state;

  document.body.classList.toggle('tv', state.tv);
  document.body.classList.toggle('admin', Boolean(state.admin));
  $('updated').textContent = `${data.updated_at ? `마지막 수정 ${stamp(data.updated_at)}` : '아직 등록된 시간표가 없습니다'}${state.offline ? '' : state.live ? ' · 실시간 연결됨' : ' · 20초마다 새 내용 확인'}`;
  if (state.admin) {
    $('title').textContent = '관리자 모드';
    $('tvBtn').hidden = true;
    state.admin.renderAdmin();
    return;
  }
  $('title').textContent = cls ? `2학년 ${cls}반 · ${dayLabel(date)}` : '2학년 꿈끼 탐색주간 시간표';
  $('tvBtn').hidden = !cls;
  $('tvBtn').textContent = state.tv ? 'TV 화면 끝내기' : 'TV 화면으로 보기';

  const dayItems = data.days.map((d) => [d, dayLabel(d) + (d === today ? ' 오늘' : '')]);
  const clsItems = [[0, '전체 학급'], ...data.classes.map((c) => [c, `2-${c}`])];
  const pickCls = (c) => { state.cls = c; render(); };
  chips($('days'), dayItems, date, pickDay);
  chips($('classes'), clsItems, cls, pickCls);
  options($('daySel'), dayItems, date, pickDay);
  options($('classSel'), clsItems, cls, pickCls);

  const empty = !data.lessons.some((r) => r.date === date) && !data.slots.some((r) => r.date === date);
  const notes = [
    !data.days.includes(today) && `오늘(${dayLabel(today)})은 시간표가 없는 날입니다. ${dayLabel(date)} 시간표를 보여 드립니다.`,
    empty && `${dayLabel(date)} 시간표는 아직 등록되지 않았습니다.`,
  ].filter(Boolean);
  $('note').hidden = !notes.length;
  $('note').textContent = notes.join(' ');

  swapView($('view'), cls ? classView(date, cls) : allView(date));

  const q = new URLSearchParams();
  if (cls) q.set('class', cls);
  if (state.tv) q.set('tv', '1');
  history.replaceState(null, '', q.size ? `?${q}` : location.pathname);
}

export function pickDay(d) {
  state.date = d;
  state.picked = d !== defaultDay(state.data.days);
  render();
}

let retry;
let asked = 0;
export async function refresh() {
  clearTimeout(retry);
  const turn = ++asked;
  try {
    const data = await loadData();
    if (turn !== asked) return; // 더 늦게 시작한 요청이 있으면 그 결과를 씁니다.
    const changed = !state.data || data.rev !== state.data.rev || state.offline;
    state.offline = false;
    if (!state.data || data.rev >= state.data.rev) { state.data = data; state.cells = indexCells(data); }
    if (changed) render();
  } catch {
    if (turn !== asked) return;
    if (!state.offline) { state.offline = true; render(); }
  }
  // 실시간 연결이 없을 때는 20초마다, 있을 때는 5분마다 확인합니다.
  retry = setTimeout(refresh, state.offline ? 5000 : state.live ? 300000 : 20000);
}

$('tvBtn').onclick = () => {
  state.tv = !state.tv;
  if (state.tv) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
  render();
};

async function enterAdmin(resume) {
  const mod = await import('./admin.js');
  if (resume ? await mod.resume() : await mod.askPin()) { state.admin = mod; mod.start(); render(); }
}
export function leaveAdmin() {
  state.admin = null;
  $('admin').replaceChildren();
  render();
}
$('adminBtn').onclick = () => enterAdmin(false);

addEventListener('offline', () => { state.offline = true; render(); });
addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// 켜 둔 TV가 자정이 지나면 새 날짜로 넘어가게 합니다.
let lastDay = seoulDate();
setInterval(() => {
  if (seoulDate() !== lastDay) { lastDay = seoulDate(); if (!state.admin) { state.picked = false; render(); } }
}, 30000);

await refresh();
watch(refresh, (live) => {
  if (state.live === live) return;
  state.live = live;
  render();
  refresh(); // 연결이 끊겼거나 돌아온 순간의 최신 내용을 확인합니다.
});
let was = false;
try { was = sessionStorage.getItem('admin') === '1'; } catch { /* 저장소를 못 쓰는 브라우저 */ }
if (was) enterAdmin(true);
