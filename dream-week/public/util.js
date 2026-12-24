export const $ = (id) => document.getElementById(id);

// 글자는 항상 텍스트로만 넣어, 입력값이 화면 코드로 실행되지 않게 합니다.
export function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (typeof props === 'string') n.className = props;
  else if (props) Object.entries(props).forEach(([k, v]) => { if (k in n) n[k] = v; else n.setAttribute(k, v); });
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== '' && k !== false));
  return n;
}
export const button = (label, onclick, cls = '') => el('button', { type: 'button', className: cls, onclick }, label);

export const seoulDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
export const dayLabel = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}.${d}(${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};
export const stamp = (iso) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
}).format(new Date(iso));

export const keyOf = (r) => `${r.date}|${r.cls}|${r.period}`;
export const cellLabel = (r) => `${dayLabel(r.date)} 2-${r.cls} ${r.period}교시`;

// "날짜|학급|교시" → { lesson, activity }
export function indexCells(data) {
  const map = new Map();
  const at = (r) => {
    const k = keyOf(r);
    if (!map.has(k)) map.set(k, {});
    return map.get(k);
  };
  const acts = new Map(data.activities.map((a) => [a.id, a]));
  data.lessons.forEach((r) => { at(r).lesson = r; });
  data.slots.forEach((r) => { if (acts.has(r.activity_id)) at(r).activity = { ...acts.get(r.activity_id), changed_on: r.changed_on }; });
  return map;
}

export function strip(kind, name, who, place, changed) {
  return el('div', `strip ${kind}`,
    el('div', 'name',
      el('b', `tag ${kind}`, kind === 'g' ? '교과' : '꿈끼'),
      changed && el('b', 'tag c', '당일 변경'),
      el('span', '', name)),
    (who || place) && el('div', 'info', who && el('span', '', who), place && el('span', '', place)));
}

export function cellBody(cell, date) {
  const { lesson: l, activity: a } = cell || {};
  return [
    l && strip('g', l.subject, l.teacher, l.place, l.changed_on === date),
    a && strip('k', a.name, a.leader, a.place, a.changed_on === date),
  ].filter(Boolean);
}

export function chips(box, items, current, pick) {
  box.replaceChildren(...items.map(([value, label]) => {
    const b = button(label, () => pick(value));
    b.setAttribute('aria-pressed', String(value === current));
    return b;
  }));
}
