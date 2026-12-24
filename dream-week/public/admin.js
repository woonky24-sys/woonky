import { api } from './data.js';
import { gridView, leaveAdmin, pickDay, refresh, state, swapView } from './app.js';
import { $, button, cellBody, cellLabel, chips, dayLabel, el, keyOf, seoulDate, stamp } from './util.js';
import { parseTsv, readTable } from './parse.js';
import { readCapture, remember as learn } from './capture.js';

const IDLE = 30 * 60 * 1000;
const ui = { tab: 'edit', panel: null, busy: false };
let box; // 탭 내용이 들어가는 곳

// ── 공통 ────────────────────────────────────────────────
let toastTimer;
function toast(text, bad) {
  const t = $('toast');
  t.textContent = text;
  t.className = bad ? 'bad' : '';
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 9000 : 4000);
}

async function send(op, data, done) {
  if (ui.busy) return false;
  ui.busy = true;
  document.body.classList.add('busy');
  try {
    const r = await api('admin', { op, data, rev: state.data.rev });
    toast(typeof done === 'function' ? done(r) : done);
    await refresh();
    return true;
  } catch (e) {
    toast(e.message, true);
    if (e.status === 401) quit();
    else await refresh();
    return false;
  } finally {
    ui.busy = false;
    document.body.classList.remove('busy');
  }
}

function ask(title, text, yes) {
  return new Promise((resolve) => {
    const d = el('dialog', { className: 'ask' }, el('h2', null, title), el('p', null, text),
      el('div', 'btns', button(yes, () => d.close('yes'), 'main'), button('취소', () => d.close())));
    d.onclose = () => { d.remove(); resolve(d.returnValue === 'yes'); };
    document.body.append(d);
    d.showModal();
  });
}

let ids = 0;
function field(label, value = '', max = 60) {
  const input = el('input', { id: `f${++ids}`, value, maxLength: max, autocomplete: 'off' });
  return { node: el('div', 'field', el('label', { htmlFor: input.id }, label), input), input, get value() { return input.value.trim(); } };
}
function check(label, checked, onchange, type = 'checkbox', name = '') {
  const input = el('input', { type, checked, name });
  if (onchange) input.onchange = () => onchange(input.checked);
  return { node: el('label', `check${type === 'radio' ? ' radio' : ''}`, input, label), input };
}
const isToday = (cells) => cells.some((c) => c.date === seoulDate());
const markBox = (on) => check('오늘 시간표에 "당일 변경" 표시하기', on);
const hint = (...t) => el('p', 'hint', ...t);

// ── 입장과 나가기 ───────────────────────────────────────
export function askPin() {
  return new Promise((resolve) => {
    let pin = '';
    let until = 0;
    const dots = el('div', { className: 'dots', 'aria-hidden': 'true' });
    const say = el('p', { className: 'say', role: 'alert' });
    const live = el('p', { className: 'sr', 'aria-live': 'polite' });
    const show = () => { dots.textContent = '●'.repeat(pin.length) + '○'.repeat(4 - pin.length); live.textContent = `${pin.length}자리 입력됨`; };
    const lock = (sec) => {
      until = Date.now() + sec * 1000;
      const tick = () => {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (!d.isConnected) return;
        if (left <= 0) { say.textContent = '이제 다시 입력할 수 있습니다.'; until = 0; return; }
        say.textContent = `비밀번호 오류가 많아 입력이 제한되었습니다. ${Math.floor(left / 60)}분 ${left % 60}초 뒤에 다시 입력해 주세요.`;
        setTimeout(tick, 1000);
      };
      tick();
    };
    const submit = async () => {
      if (pin.length !== 4 || ui.busy || until) return;
      ui.busy = true;
      say.textContent = '확인하는 중입니다.';
      try {
        await api('login', { pin });
        d.close('yes');
      } catch (e) {
        if (e.locked) lock(e.locked); else say.textContent = e.message;
      } finally {
        ui.busy = false;
        pin = '';
        show();
      }
    };
    const press = (k) => {
      if (ui.busy || until) return;
      if (k === '지움') pin = pin.slice(0, -1);
      else if (/^\d$/.test(k) && pin.length < 4) pin += k;
      show();
      if (pin.length === 4 && k !== '지움') submit();
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '지움', '0'].map((k) => button(k, () => press(k)));
    const d = el('dialog', { className: 'pin' }, el('h2', null, '관리자 입장'), el('p', null, '숫자 4자리 비밀번호를 입력해 주세요.'),
      dots, live, el('div', 'keys', keys, button('취소', () => d.close())), say);
    d.onkeydown = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('지움');
    };
    d.onclose = () => { d.remove(); resolve(d.returnValue === 'yes'); };
    show();
    document.body.append(d);
    d.showModal();
  });
}

const remember = (on) => { try { if (on) sessionStorage.setItem('admin', '1'); else sessionStorage.removeItem('admin'); } catch { /* 무시 */ } };
export async function resume() {
  try { await api('admin', { op: 'touch' }); return true; } catch { remember(false); return false; }
}

let lastUse;
let lastTouch;
let timer;
const used = () => { lastUse = Date.now(); };
async function watchIdle() {
  const now = Date.now();
  if (now - lastUse >= IDLE) { toast('30분간 사용하지 않아 관리자 모드에서 나왔습니다.'); quit(true); return; }
  // 쓰는 동안에는 2분마다 서버에 알려 접속을 이어 갑니다.
  if (lastUse > lastTouch && now - lastTouch > 120000) {
    lastTouch = now;
    try { await api('admin', { op: 'touch' }); } catch (e) { if (e.status === 401) { toast(e.message, true); quit(); } }
  }
}
export function start() {
  remember(true);
  Object.assign(ui, { tab: 'edit', panel: null });
  used();
  lastTouch = Date.now();
  ['pointerdown', 'keydown', 'input', 'wheel'].forEach((e) => addEventListener(e, used, { passive: true }));
  clearInterval(timer);
  timer = setInterval(watchIdle, 15000);
  const tabs = [['edit', '시간표 수정'], ['bulk', '공통 활동 일괄 적용'], ['photo', '컴시간 캡처 등록'], ['paste', '엑셀 붙여넣기'], ['log', '변경 이력']];
  const nav = el('nav', { className: 'tabs', 'aria-label': '관리자 메뉴' });
  const pick = (t) => { if (ui.busy) return; ui.tab = t; closePanel(); chips(nav, tabs, t, pick); open(); };
  box = el('main', 'adminbox');
  $('admin').replaceChildren(el('div', 'adminbar', nav, button('관리자 나가기', () => quit(true), 'exit')), box);
  chips(nav, tabs, ui.tab, pick);
  open();
}
function quit(tell) {
  if (tell) api('logout').catch(() => {});
  remember(false);
  clearInterval(timer);
  ['pointerdown', 'keydown', 'input', 'wheel'].forEach((e) => removeEventListener(e, used));
  closePanel();
  leaveAdmin();
}

const TABS = { edit: editTab, bulk: bulkTab, photo: () => pasteTab(true), paste: () => pasteTab(false), log: logTab };
let update = () => {}; // 새 데이터가 왔을 때 탭이 스스로 갱신하는 함수
function open() { update = () => {}; box.replaceChildren(); update = TABS[ui.tab]() || (() => {}); update(); }
export function renderAdmin() { if (box) { update(); ui.panel?.check(); } }

// ── 시간표 수정 ─────────────────────────────────────────
function editTab() {
  const days = el('div', 'row days');
  const undo = button('방금 저장한 변경 되돌리기', undoLast);
  const grid = el('div');
  const acts = el('div', 'acts');
  box.append(el('div', 'bar', days, undo), hint('칸을 누르면 교과와 꿈끼 활동을 따로 고칠 수 있습니다.'), grid, acts);
  return () => {
    const { data, date } = state;
    chips(days, data.days.map((d) => [d, dayLabel(d) + (d === seoulDate() ? ' 오늘' : '')]), date, pickDay);
    swapView(grid, gridView(data.classes, (c) => `2-${c}`, (cls, period) => {
      const at = { date, cls, period };
      const body = cellBody(state.cells.get(keyOf(at)), date);
      const b = button('', () => openCell(at), 'cell');
      b.append(...(body.length ? body : [el('span', 'none', '추가')]));
      b.setAttribute('aria-label', `${cellLabel(at)} 수정. ${b.textContent}`);
      if (ui.panel?.key === keyOf(at)) b.classList.add('on');
      return b;
    }));
    const count = new Map();
    data.slots.forEach((s) => count.set(s.activity_id, (count.get(s.activity_id) || 0) + 1));
    acts.replaceChildren(el('h2', null, '등록된 꿈끼 활동'), data.activities.length
      ? el('ul', null, data.activities.map((a) => el('li', null,
        el('span', null, el('b', null, a.name), ` ${[a.leader, a.place].filter(Boolean).join(' · ')}`),
        el('span', null, `${count.get(a.id) || 0}칸`), button('수정·삭제', () => openActivity(a.id)))))
      : hint('아직 없습니다. "공통 활동 일괄 적용"에서 등록할 수 있습니다.'));
  };
}

async function undoLast() {
  try {
    const list = await api('admin', { op: 'history' });
    const b = list.find((x) => !x.undone_at && x.kind !== 'undo');
    if (!b) { toast('되돌릴 변경이 없습니다.'); return; }
    await undoBatch(b);
  } catch (e) { toast(e.message, true); if (e.status === 401) quit(); }
}
async function undoBatch(b) {
  if (await ask('이 변경을 되돌릴까요?', `${stamp(b.created_at)} · ${b.summary}`, '되돌리기')) {
    closePanel();
    return send('undo', { batch: b.id }, '되돌렸습니다.');
  }
  return false;
}

// ── 오른쪽 수정 창 ──────────────────────────────────────
function closePanel() { ui.panel?.node.remove(); ui.panel = null; document.body.classList.remove('paneled'); }
function openPanel(key, title, build) {
  closePanel();
  const body = el('div');
  const stale = el('p', { className: 'stale', hidden: true }, '이 칸이 다른 곳에서 바뀌었습니다. ', button('최신 내용 불러오기', () => fill()));
  const node = el('aside', { className: 'panel', 'aria-label': title },
    el('div', 'phead', el('h2', { tabIndex: -1 }, title), button('닫기', () => { closePanel(); renderAdmin(); })), stale, body);
  let print;
  const fill = () => {
    const r = build();
    if (!r) { closePanel(); renderAdmin(); return; }
    print = r.print;
    stale.hidden = true;
    body.replaceChildren(...r.nodes);
  };
  ui.panel = { key, node, fill, check: () => { const now = build(true); if (!now) stale.hidden = false; else if (now.print !== print) stale.hidden = false; } };
  document.body.append(node);
  document.body.classList.add('paneled');
  fill();
  node.querySelector('h2')?.focus();
  node.onkeydown = (e) => { if (e.key === 'Escape') { closePanel(); renderAdmin(); } };
}
// 저장에 성공하면 창을 최신 내용으로 다시 채웁니다.
async function save(op, data, done) {
  if (await send(op, data, done)) ui.panel?.fill();
}

function openCell(at) {
  const key = keyOf(at);
  openPanel(key, cellLabel(at), (peek) => {
    const { lesson: l, activity: a } = state.cells.get(key) || {};
    const print = JSON.stringify([l, a]);
    if (peek) return { print };
    return { print, nodes: [lessonForm(at, l), activityForm(a, at)] };
  });
  renderAdmin();
}

function lessonForm(at, l) {
  const [s, t, p] = [field('과목', l?.subject), field('교사', l?.teacher), field('장소', l?.place)];
  const mark = isToday([at]) && markBox(true);
  return el('form', { className: 'card g', onsubmit: (e) => {
    e.preventDefault();
    if (!s.value) { toast('과목을 입력해 주세요.', true); s.input.focus(); return; }
    save('save_lesson', { ...at, subject: s.value, teacher: t.value, place: p.value, mark: Boolean(mark && mark.input.checked) }, '교과를 저장했습니다.');
  } },
  el('h3', null, el('b', 'tag g', '교과'), l ? '' : ' 아직 없습니다'), s.node, t.node, p.node, mark && mark.node,
  el('div', 'btns', el('button', { type: 'submit', className: 'main' }, l ? '교과 저장' : '교과 추가'),
    l && button('교과 삭제', async () => {
      if (await ask('교과를 삭제할까요?', `${cellLabel(at)} ${l.subject}. 꿈끼 활동은 그대로 남습니다.`, '삭제')) save('delete_lesson', at, '교과를 삭제했습니다.');
    })));
}

const slotsOf = (id) => state.data.slots.filter((s) => s.activity_id === id)
  .sort((x, y) => x.date.localeCompare(y.date) || x.period - y.period || x.cls - y.cls);

function openActivity(id) {
  openPanel(`a${id}`, '공통 활동 수정', (peek) => {
    const a = state.data.activities.find((x) => x.id === id);
    if (!a) return null;
    const print = JSON.stringify([a, slotsOf(id)]);
    return peek ? { print } : { print, nodes: [activityForm(a, null)] };
  });
  renderAdmin();
}

// at이 있으면 그 칸에서 연 것, 없으면 활동 목록에서 연 것
function activityForm(a, at) {
  const [n, w, p] = [field('활동명', a?.name), field('담당자', a?.leader), field('장소', a?.place)];
  const slots = a ? slotsOf(a.id) : [];
  const picked = new Set(slots.filter((s) => !at || keyOf(s) === keyOf(at)).map(keyOf));
  let all = !at;
  const many = slots.length > 1;
  const list = el('div', { className: 'picks', hidden: all || !many }, slots.map((s) => check(cellLabel(s), picked.has(keyOf(s)),
    (on) => { if (on) picked.add(keyOf(s)); else picked.delete(keyOf(s)); }).node));
  const choose = (v) => () => { all = v; list.hidden = v; };
  const scope = many && el('fieldset', null, el('legend', null, '어디까지 바꿀까요?'),
    check('선택한 칸만', !all, choose(false), 'radio', 'scope').node, check(`적용된 전체 ${slots.length}칸`, all, choose(true), 'radio', 'scope').node, list);
  const cells = () => slots.filter((s) => picked.has(keyOf(s))).map(({ date, cls, period }) => ({ date, cls, period }));
  const target = () => (all || !many ? slots : cells());
  const mark = isToday(at ? [at] : slots) && markBox(true);
  const marked = () => Boolean(mark && mark.input.checked);

  return el('form', { className: 'card k', onsubmit: (e) => {
    e.preventDefault();
    if (!n.value) { toast('활동명을 입력해 주세요.', true); n.input.focus(); return; }
    const body = { name: n.value, leader: w.value, place: p.value, mark: marked() };
    if (!a) { save('apply_activity', { ...body, cells: [at], mode: 'skip' }, '활동을 추가했습니다.'); return; }
    const t = target();
    if (!t.length) { toast('바꿀 칸을 선택해 주세요.', true); return; }
    save('edit_activity', { ...body, activity_id: a.id, all: t.length === slots.length, cells: cells() }, (r) => `${r.count}칸의 활동을 저장했습니다.`);
  } },
  el('h3', null, el('b', 'tag k', '꿈끼'), a ? (many ? ` 공통 활동 · ${slots.length}칸에 적용됨` : '') : ' 아직 없습니다'),
  n.node, w.node, p.node, scope, mark && mark.node,
  el('div', 'btns', el('button', { type: 'submit', className: 'main' }, a ? '활동 저장' : '활동 추가'),
    a && button('활동 삭제', async () => {
      const t = target();
      if (!t.length) { toast('삭제할 칸을 선택해 주세요.', true); return; }
      if (await ask('활동을 삭제할까요?', `"${a.name}"을(를) ${t.length}칸에서 삭제합니다. 교과는 그대로 남습니다.`, '삭제')) {
        save('delete_activity', { activity_id: a.id, all: t.length === slots.length, cells: cells() }, (r) => `${r.count}칸에서 활동을 삭제했습니다.`);
      }
    })));
}

// ── 공통 활동 일괄 적용 ─────────────────────────────────
function bulkTab() {
  const [n, w, p] = [field('활동명'), field('담당자'), field('장소')];
  const sel = { days: new Set(), classes: new Set(), periods: new Set() };
  let mode = 'skip';
  const { data } = state;
  const group = (title, set, items, allLabel) => {
    const boxes = items.map(([v, label]) => check(label, false, (on) => { if (on) set.add(v); else set.delete(v); sync(); update(); }));
    const all = allLabel && check(allLabel, false, (on) => { items.forEach(([v], i) => { boxes[i].input.checked = on; if (on) set.add(v); else set.delete(v); }); update(); });
    const sync = () => { if (all) all.input.checked = set.size === items.length; };
    return el('fieldset', 'group', el('legend', null, title), all && all.node, boxes.map((b) => b.node));
  };
  const preview = el('div', 'preview');
  const mark = markBox(true);
  const go = el('button', { type: 'submit', className: 'main big' });
  let plan = { cells: [], clash: [] };
  const form = el('form', { className: 'bulk', onsubmit: async (e) => {
    e.preventDefault();
    if (!n.value) { toast('활동명을 입력해 주세요.', true); n.input.focus(); return; }
    const ok = await send('apply_activity', { name: n.value, leader: w.value, place: p.value, cells: plan.cells, mode, mark: mark.input.checked && isToday(plan.cells) },
      (r) => `${r.count}칸에 적용했습니다.`);
    if (ok) open();
  } },
  el('div', 'cols', el('div', 'card k', el('h2', null, '활동 내용'), n.node, w.node, p.node),
    el('div', null, group('날짜', sel.days, data.days.map((d) => [d, dayLabel(d)]), '모든 날짜'),
      group('학급', sel.classes, data.classes.map((c) => [c, `2-${c}`]), '학년 전체'),
      group('교시', sel.periods, data.periods.map((x) => [x.no, `${x.no}교시`])))),
  preview, el('div', 'btns', go, el('span', 'hint', '교과는 바뀌지 않습니다.')));
  box.append(form);
  [n, w, p].forEach((f) => { f.input.oninput = () => update(); });

  return () => {
    const cells = [];
    state.data.days.filter((d) => sel.days.has(d)).forEach((date) => state.data.periods.filter((x) => sel.periods.has(x.no))
      .forEach(({ no }) => state.data.classes.filter((c) => sel.classes.has(c)).forEach((cls) => cells.push({ date, cls, period: no }))));
    const clash = cells.filter((c) => state.cells.get(keyOf(c))?.activity);
    plan = { cells, clash };
    const count = cells.length - (mode === 'skip' ? clash.length : 0);
    go.disabled = !count;
    go.textContent = count ? `${count}칸에 적용하기` : '적용할 칸이 없습니다';
    if (!cells.length) { preview.replaceChildren(el('h2', null, '미리 보기'), hint('날짜, 학급, 교시를 선택하면 적용될 칸이 여기에 나타납니다.')); return; }
    const clss = state.data.classes.filter((c) => sel.classes.has(c));
    const inPlan = new Set(cells.map(keyOf));
    const table = (date) => el('div', 'pv', el('h3', null, dayLabel(date)), el('div', 'wrap', el('table', { className: 'mini' },
      el('thead', null, el('tr', null, el('th', null, '교시'), clss.map((c) => el('th', { scope: 'col' }, `2-${c}`)))),
      el('tbody', null, state.data.periods.filter((x) => sel.periods.has(x.no)).map(({ no }) => el('tr', null, el('th', { scope: 'row' }, `${no}교시`),
        clss.filter((c) => inPlan.has(`${date}|${c}|${no}`)).map((c) => {
          const old = state.cells.get(`${date}|${c}|${no}`)?.activity;
          if (!old) return el('td', 'new', '새로 적용');
          return el('td', `clash ${mode}`, el('b', null, mode === 'skip' ? '건너뜀' : '덮어씀'), el('br'), `기존: ${old.name}`);
        })))))));
    const radio = (v, t) => check(t, mode === v, () => { mode = v; update(); }, 'radio', 'mode').node;
    preview.replaceChildren(
      el('h2', null, clash.length ? `미리 보기: ${cells.length}칸 중 ${clash.length}칸에 이미 다른 활동이 있습니다` : `미리 보기: ${cells.length}칸에 새로 적용됩니다`),
      ...state.data.days.filter((d) => sel.days.has(d)).map(table),
      ...(clash.length ? [el('fieldset', 'clashbox', el('legend', null, `겹치는 ${clash.length}칸은`), radio('skip', '건너뛰기 (기존 활동 유지)'), radio('overwrite', '덮어쓰기 (새 활동으로 바꿈)'))] : []),
      ...(isToday(cells) ? [mark.node] : []));
  };
}

// ── 컴시간 캡처 읽기 ────────────────────────────────────
// 읽은 낱말을 사람이 확인하면 엑셀 표와 같은 모양으로 넘겨줍니다.
function capture(onTable) {
  const pick = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const status = el('p', { className: 'say left', role: 'status' });
  const zone = el('div', { className: 'drop', tabIndex: 0 }, el('b', null, '캡처를 여기에 붙여 넣으세요 (Ctrl+V)'), el('span', 'hint', '그림 파일을 끌어다 놓아도 됩니다.'), button('그림 파일 고르기', () => pick.click()));
  const review = el('div');
  let turn = 0;
  let read = null;

  const table = () => {
    const { classes, periods } = state.data;
    const at = new Map(read.cells.map((c) => [`${c.period}|${c.cls}`, c.words.map((i) => read.words[i].text)]));
    onTable([['교시', ...classes.map((c) => `2-${c}`)], ...periods.filter((p) => read.cells.some((c) => c.period === p.no))
      .map((p) => [String(p.no), ...classes.map((c) => (at.get(`${p.no}|${c}`) || []).join('\n'))])], read);
  };
  const show = () => {
    const words = read.words.map((w, i) => ({ w, i })).sort((a, b) => a.w.sure - b.w.sure || a.w.line - b.w.line || a.w.text.localeCompare(b.w.text, 'ko'));
    const left = el('p', 'hint');
    const count = () => { const n = read.words.filter((w) => !w.sure).length; left.textContent = n ? `노란색 "확인 필요" ${n}개를 먼저 봐 주세요. 그림과 글자가 다르면 고치고, 같으면 "맞음"을 누르세요.` : '모두 확인했습니다. 그림과 글자가 같은지 한 번 훑어봐 주세요.'; };
    const card = ({ w }) => {
      const f = field(`${['과목', '교사', '장소'][w.line]} · ${w.count}칸`, w.text);
      w.image.setAttribute('role', 'img');
      w.image.setAttribute('aria-label', '캡처에서 잘라 낸 글자');
      const flag = el('span', 'tag k', '확인 필요');
      const okay = button('맞음', () => { w.sure = true; paint(); }, 'small');
      const node = el('div', 'word', w.image, f.node, el('div', 'row', flag, okay));
      const paint = () => { node.classList.toggle('doubt', !w.sure); flag.hidden = okay.hidden = w.sure; count(); };
      f.input.oninput = () => { w.text = f.value; w.edited = true; table(); };
      f.input.onchange = () => { if (w.text) { w.sure = true; paint(); } };
      paint();
      return node;
    };
    review.replaceChildren(el('div', 'card', el('h2', null, `읽은 낱말 확인 (${words.length}개)`), left,
      hint('같은 낱말은 한 번만 고치면 모든 칸에 적용됩니다.'), el('div', 'words', words.map(card))));
    count();
    table();
  };
  const take = async (file) => {
    if (!file) return;
    const mine = ++turn;
    const { data } = state;
    read = null;
    review.replaceChildren();
    onTable(null);
    status.classList.remove('bad');
    try {
      const got = await readCapture(file, {
        classes: data.classes, periods: data.periods, days: data.days,
        subjects: [...new Set(data.lessons.map((l) => l.subject))], teachers: [...new Set(data.lessons.map((l) => l.teacher).filter(Boolean))],
      }, (t) => { if (mine === turn) status.textContent = t; });
      if (mine !== turn || !zone.isConnected) return;
      read = got;
      const n = got.cells.filter((c) => c.words.length).length;
      status.textContent = `${n}칸을 읽었습니다. ${got.day ? `제목에서 ${dayLabel(got.day)}을 찾아 날짜를 맞췄습니다.` : '제목에서 날짜를 찾지 못했습니다. 날짜를 직접 골라 주세요.'}`;
      show();
    } catch (e) {
      if (mine !== turn) return;
      console.error(e);
      status.classList.add('bad');
      status.textContent = /[가-힣]/.test(e?.message) ? e.message : '캡처를 읽지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.';
    }
  };
  const imageOf = (t) => [...(t?.files || [])].find((f) => f.type.startsWith('image/'));
  pick.onchange = () => { take(pick.files[0]); pick.value = ''; };
  const onPaste = (e) => {
    if (!zone.isConnected) { document.removeEventListener('paste', onPaste); return; }
    const f = imageOf(e.clipboardData);
    if (f) { e.preventDefault(); take(f); }
  };
  document.addEventListener('paste', onPaste);
  zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = (e) => { e.preventDefault(); zone.classList.remove('over'); take(imageOf(e.dataTransfer)); };
  return {
    node: el('div', null, zone, pick, status), review,
    doubts: () => (read ? read.words.filter((w) => !w.sure || !w.text).length : 0),
    done: () => { learn(read.words); read = null; review.replaceChildren(); status.textContent = ''; },
  };
}

// ── 표 등록 (컴시간 캡처, 엑셀 붙여넣기) ────────────────
function pasteTab(photo) {
  let kind = 'lessons';
  let date = state.date;
  let rows = null; // 붙여 넣은 표
  let clear = false;
  let places = {};
  try { places = JSON.parse(localStorage.getItem('places')) || {}; } catch { /* 처음 쓰는 경우 */ }
  const days = el('div', 'row days');
  const area = el('textarea', { rows: 5, placeholder: '여기를 누르고 붙여넣기(Ctrl+V) 하세요.', 'aria-label': '표 붙여넣는 곳' });
  const placeBox = el('div');
  const out = el('div', 'preview');
  const mark = markBox(false);
  const kinds = el('div', 'row');

  area.onpaste = (e) => {
    const html = e.clipboardData?.getData('text/html');
    const table = html && new DOMParser().parseFromString(html, 'text/html').querySelector('table');
    if (table) {
      table.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
      // 웹 화면의 <div>과목</div><div>교사</div>도 두 줄로 읽습니다.
      table.querySelectorAll('td div, td p').forEach((b) => b.append('\n'));
      const got = [...table.rows].map((r) => [...r.cells].map((c) => c.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim()));
      if (got.some((r) => r.length > 2)) {
        e.preventDefault();
        area.value = got.map((r) => r.map((c) => (/["\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n');
        read();
        return;
      }
    }
    setTimeout(read);
  };
  area.oninput = () => read();
  const cap = photo && capture((t, got) => {
    if (got?.day && !got.placed) { date = got.day; got.placed = true; }
    rows = t;
    update();
  });
  const read = () => { rows = area.value.trim() ? parseTsv(area.value) : null; update(); };

  if (photo) box.append(
    el('div', 'card', el('h2', null, '1. 컴시간 알리미 캡처를 넣어 주세요'),
      hint('왼쪽 교시 줄부터 마지막 반까지 모두 보이게 캡처해 주세요. 제목의 날짜(예: 수(30일))까지 넣으면 날짜도 자동으로 맞춥니다.'),
      hint('그림은 이 기기 안에서만 읽으며 인터넷으로 보내거나 저장하지 않습니다.'), cap.node,
      el('h2', null, '2. 어느 날짜의 시간표인가요?'), days), cap.review, placeBox, out);
  else box.append(
    el('div', 'card', el('h2', null, '1. 무엇을 등록할까요?'), kinds, el('h2', null, '2. 어느 날짜인가요?'), days,
      el('h2', null, '3. 표를 붙여 넣어 주세요'),
      hint('컴시간 알리미처럼 위쪽에 학급, 왼쪽에 교시가 있는 표를 제목 줄까지 복사해 주세요. 칸 안은 "과목 교사 장소" 순서입니다. 이름에 띄어쓰기가 있으면 "과목 / 교사 / 장소"처럼 빗금으로 나눠 주세요.'),
      hint('"날짜, 학급, 교시, 과목, 교사, 장소" 제목이 있는 목록도 읽을 수 있습니다.'), area), placeBox, out);

  return () => {
    const { data } = state;
    const lesson = kind === 'lessons';
    chips(kinds, [['lessons', '교과'], ['activities', '꿈끼 활동']], kind, (k) => { kind = k; update(); });
    chips(days, data.days.map((d) => [d, dayLabel(d)]), date, (d) => { date = d; update(); });
    if (!rows) { placeBox.replaceChildren(); out.replaceChildren(); return; }
    const { cells, problems } = readTable(rows, { days: data.days, classes: data.classes, periods: data.periods.map((p) => p.no), date });
    const filled = cells.filter((c) => c.name);
    const blank = cells.filter((c) => !c.name && state.cells.get(keyOf(c))?.[lesson ? 'lesson' : 'activity']);

    // 표에 장소가 없는 과목의 장소를 한 번만 정합니다.
    const names = lesson ? [...new Set(filled.filter((c) => !c.place).map((c) => c.name))].sort() : [];
    const shown = [...placeBox.querySelectorAll('[data-s]')].map((x) => x.dataset.s).join();
    if (shown !== names.join()) {
      placeBox.replaceChildren(...(names.length ? [el('details', 'card', el('summary', null, '과목별 장소 정하기 (선택)'),
        hint('표에 장소가 없는 과목입니다. 비워 두면 장소 없이 등록됩니다.'),
        el('div', 'places', names.map((s) => {
          const f = field(s, places[s] || '');
          f.node.dataset.s = s;
          f.input.oninput = () => { places[s] = f.value; try { localStorage.setItem('places', JSON.stringify(places)); } catch { /* 무시 */ } update(); };
          return f.node;
        })))] : []));
    }
    const ready = filled.map((c) => ({ ...c, place: c.place || (lesson ? places[c.name] || '' : '') }));
    const same = (c) => {
      const old = state.cells.get(keyOf(c));
      const o = lesson ? old?.lesson && [old.lesson.subject, old.lesson.teacher, old.lesson.place] : old?.activity && [old.activity.name, old.activity.leader, old.activity.place];
      return o ? (o.join('|') === [c.name, c.who, c.place].join('|') ? 'same' : 'change') : 'new';
    };
    const list = [...ready, ...(clear ? blank : [])];
    const work = ready.filter((c) => same(c) !== 'same').length + (clear ? blank.length : 0);
    const changed = ready.filter((c) => same(c) === 'change').length;
    const byKey = new Map(list.map((c) => [keyOf(c), c]));
    const dates = [...new Set(cells.map((c) => c.date))].sort();
    const go = button(work ? `${work}칸 등록하기` : '새로 등록할 칸이 없습니다', async () => {
      const left = photo ? cap.doubts() : 0;
      if (left && !await ask('아직 확인하지 않은 낱말이 있습니다', `"확인 필요" ${left}개를 읽은 그대로 등록합니다. 잘못 읽은 이름이 시간표에 나올 수 있습니다.`, '그대로 등록')) return;
      const key = lesson ? (c) => ({ subject: c.name, teacher: c.who }) : (c) => ({ name: c.name, leader: c.who });
      const ok = await send(lesson ? 'import_lessons' : 'import_activities', {
        rows: list.map((c) => ({ date: c.date, cls: c.cls, period: c.period, place: c.place, ...key(c) })), mark: mark.input.checked && isToday(list),
      }, (r) => `${r.count}칸을 등록했습니다.`);
      if (ok) { if (photo) cap.done(); area.value = ''; rows = null; state.date = date; state.picked = true; update(); }
    }, 'main big');
    go.disabled = !work;

    out.replaceChildren(
      el('h2', null, `${photo ? 3 : 4}. 확인: ${filled.length}칸을 읽었습니다${changed ? ` (그중 ${changed}칸은 기존 내용이 바뀝니다)` : ''}`),
      ...(problems.length ? [el('ul', 'problems', problems.slice(0, 10).map((t) => el('li', null, t)), problems.length > 10 && el('li', null, `그 밖에 ${problems.length - 10}건`))] : []),
      ...dates.map((d) => el('div', 'pv', el('h3', null, dayLabel(d)), el('div', 'wrap', el('table', { className: 'mini wide' },
        el('thead', null, el('tr', null, el('th', null, '교시'), data.classes.map((c) => el('th', { scope: 'col' }, `2-${c}`)))),
        el('tbody', null, data.periods.map(({ no }) => el('tr', null, el('th', { scope: 'row' }, `${no}교시`), data.classes.map((c) => {
          const x = byKey.get(`${d}|${c}|${no}`);
          if (!x) return el('td');
          if (!x.name) return el('td', 'clash overwrite', '지움');
          const s = same(x);
          return el('td', s === 'change' ? 'change' : s === 'same' ? 'same' : lesson ? 'newg' : 'new', el('b', null, x.name), x.who && el('div', null, x.who), x.place && el('div', null, x.place), s === 'change' && el('small', null, '바뀜'));
        })))))))),
      ...(blank.length ? [check(`표에서 비어 있는 ${blank.length}칸은 기존 ${lesson ? '교과' : '활동'}을 지우기`, clear, (on) => { clear = on; update(); }).node] : []),
      ...(isToday(list) ? [mark.node] : []),
      el('div', 'btns', go, el('span', 'hint', lesson ? '꿈끼 활동은 바뀌지 않습니다.' : '교과는 바뀌지 않습니다.')));
  };
}

// ── 변경 이력 ───────────────────────────────────────────
function describe(c, names) {
  const at = c.after || c.before;
  if (c.tbl === 'activities') return null;
  const text = (r) => (!r ? '없음' : c.tbl === 'lessons' ? [r.subject, r.teacher, r.place].filter(Boolean).join(' · ') : names.get(r.activity_id) || '활동');
  const [x, y] = [text(c.before), text(c.after)];
  return `${cellLabel(at)} ${c.tbl === 'lessons' ? '교과' : '꿈끼'}: ${x === y ? `${x} (표시만 바뀜)` : `${x} → ${y}`}`;
}
function logTab() {
  const list = el('ol', 'log');
  box.append(el('h2', null, '변경 이력'), hint('최근 100건입니다. 되돌리면 그 변경 직전 상태로 돌아갑니다. "되돌림"을 다시 되돌리면 원래 변경이 살아납니다.'), list);
  let rev = -1;
  return async () => {
    if (rev === state.data.rev) return;
    rev = state.data.rev;
    let items;
    try { items = await api('admin', { op: 'history' }); } catch (e) { toast(e.message, true); if (e.status === 401) quit(); return; }
    const names = new Map(state.data.activities.map((a) => [a.id, a.name]));
    items.forEach((b) => (b.changes || []).forEach((c) => { if (c.tbl === 'activities') { const a = c.after || c.before; if (!names.has(a.id)) names.set(a.id, a.name); } }));
    list.replaceChildren(...items.map((b) => {
      const lines = (b.changes || []).map((c) => (c.tbl === 'activities' && c.before && c.after
        ? `활동 내용: ${[c.before.name, c.before.leader, c.before.place].join(' · ')} → ${[c.after.name, c.after.leader, c.after.place].join(' · ')}` : describe(c, names))).filter(Boolean);
      return el('li', b.undone_at ? 'undone' : null,
        el('div', null, el('span', 'when2', stamp(b.created_at)), el('b', null, b.summary), b.undone_at && el('span', 'tag c', '되돌림'),
          el('details', null, el('summary', null, '자세히'), el('ul', null, lines.map((t) => el('li', null, t)), (b.changes || []).length >= 60 && el('li', null, '처음 60건만 표시합니다.')))),
        !b.undone_at && button('되돌리기', () => undoBatch(b)));
    }), ...(items.length ? [] : [el('li', null, '아직 변경 이력이 없습니다.')]));
  };
}
