// 컴시간 알리미 캡처를 이 기기 안에서 읽습니다. 그림은 어디로도 보내지 않습니다.
import { dayFromTitle, knownSubjects, matchWord, periodFromLabel } from './words.js';

const BASE = new URL('./vendor/ocr/', import.meta.url).href;
let engine;
function loadEngine() {
  engine ||= (async () => {
    const { default: T } = await import('./vendor/ocr/tesseract.esm.min.js');
    const w = await T.createWorker('kor', 1, {
      workerPath: `${BASE}worker.min.js`, corePath: `${BASE}tesseract-core-simd-lstm.wasm.js`, langPath: BASE.replace(/\/$/, ''), workerBlobURL: false,
    });
    await w.setParameters({ tessedit_pageseg_mode: '7' }); // 한 줄씩 읽기
    return w;
  })().catch((e) => { engine = null; throw e; });
  return engine;
}

// ── 격자 찾기 ───────────────────────────────────────────
// 양옆보다 어두운 가는 선이 절반 넘게 이어지는 자리
function lines(at, length, across) {
  const hits = [];
  for (let i = 3; i < length - 3; i++) {
    let n = 0;
    for (let j = 0; j < across; j++) { const v = at(i, j); if (v < at(i - 3, j) - 7 && v < at(i + 3, j) - 7) n++; }
    if (n > across * 0.55) hits.push(i);
  }
  const out = [];
  hits.forEach((i) => { const last = out.at(-1); if (last && i - last[1] <= 2) last[1] = i; else out.push([i, i]); });
  return out.map(([a, b]) => ({ a, b }));
}
const middle = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];
// 그림 가장자리에서 잘린 바깥 선을 보충합니다.
function withEdges(ls, size) {
  if (ls.length < 2) return ls;
  const gap = middle(ls.slice(1).map((l, i) => l.a - ls[i].b));
  return [...(ls[0].a > gap * 0.5 ? [{ a: -1, b: -1 }] : []), ...ls, ...(size - ls.at(-1).b > gap * 0.5 ? [{ a: size, b: size }] : [])];
}

function findGrid(gray, W, H, count) {
  let ys = lines((i, j) => gray[i * W + j], H, W);
  if (ys.length < 3) return null;
  const [top, bottom] = [ys[0].b + 1, ys.at(-1).a];
  const xs = withEdges(lines((i, j) => gray[(top + j) * W + i], W, bottom - top), W);
  ys = withEdges(ys, H);
  // 너비가 같은 칸이 학급 수만큼 이어지는 곳
  const w = xs.slice(1).map((l, i) => l.a - xs[i].b);
  const m = middle(w);
  let best = [0, 0];
  for (let i = 0, from = 0; i <= w.length; i++) {
    if (i < w.length && Math.abs(w[i] - m) <= Math.max(2, m * 0.05)) continue;
    if (i - from > best[1] - best[0]) best = [from, i];
    from = i + 1;
  }
  const first = best[1] - best[0] === count + 1 ? best[0] + 1 : best[0]; // 교시 칸의 너비가 같으면 하나 더 잡힙니다.
  if (best[1] - first !== count || first < 1) return null;
  return { xs, ys, first, unit: m / 85 };
}

// ── 글자 그림 ───────────────────────────────────────────
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const pen = (c) => c.getContext('2d', { willReadFrequently: true });

// 칸 안에서 글자 줄마다 { x, y, w, h, bg }
function textLines(gray, W, x0, y0, x1, y1, unit) {
  const all = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) all.push(gray[y * W + x]);
  const bg = middle(all);
  const dark = (x, y) => gray[y * W + x] < bg - 60;
  const bands = [];
  for (let y = y0; y < y1; y++) {
    let ink = false;
    for (let x = x0; x < x1 && !ink; x++) ink = dark(x, y);
    if (!ink) continue;
    const last = bands.at(-1);
    if (last && y - last[1] <= Math.max(1, Math.round(2 * unit)) + 1) last[1] = y; else bands.push([y, y]);
  }
  return bands.filter(([a, b]) => b - a >= 4 * unit).map(([a, b]) => {
    let [l, r] = [x1, x0];
    for (let y = a; y <= b; y++) for (let x = x0; x < x1; x++) if (dark(x, y)) { l = Math.min(l, x); r = Math.max(r, x); }
    return { x: l, y: a, w: r - l + 1, h: b - a + 1, bg };
  });
}

// 흰 바탕 검은 글씨로 키운 그림
function enlarge(src, b, height = 44, pad = 14) {
  const k = height / Math.max(b.h, 8);
  const c = canvas(Math.round(b.w * k) + pad * 2, Math.round(b.h * k) + pad * 2);
  const g = pen(c);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, b.x, b.y, b.w, b.h, pad, pad, b.w * k, b.h * k);
  const d = g.getImageData(0, 0, c.width, c.height);
  const bg = b.bg ?? 255;
  for (let i = 0; i < d.data.length; i += 4) {
    const v = d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.min(255, (v / bg) * 255);
  }
  g.putImageData(d, 0, 0);
  return c;
}

// 같은 낱말인지 비교하는 작은 그림 (평균 0, 크기 1)
const [PW, PH] = [40, 16];
function print(big, b) {
  const g = pen(canvas(PW, PH));
  g.imageSmoothingQuality = 'high';
  g.drawImage(big, 14, 14, big.width - 28, big.height - 28, 0, 0, PW, PH);
  const d = g.getImageData(0, 0, PW, PH).data;
  const v = Array.from({ length: PW * PH }, (_, i) => 255 - d[i * 4]);
  const mean = v.reduce((x, y) => x + y) / v.length;
  const size = Math.hypot(...v.map((x) => x - mean)) || 1;
  return { ratio: b.w / b.h, v: v.map((x) => (x - mean) / size) };
}
const alike = (p, q) => (Math.abs(p.ratio / q.ratio - 1) > 0.12 ? 0 : p.v.reduce((s, x, i) => s + x * q.v[i], 0));
const SAME = 0.965;

// 확인해 준 낱말은 이 기기에 기억해 다음 캡처에서 바로 씁니다.
const recall = () => { try { return JSON.parse(localStorage.getItem('capwords')) || []; } catch { return []; } };
export function remember(words) {
  const now = words.filter((w) => w.text).map((w) => ({ line: w.line, text: w.text, ratio: +w.print.ratio.toFixed(3), v: w.print.v.map((x) => Math.round(x * 1000)) }));
  const old = recall().filter((o) => !now.some((n) => n.line === o.line && alike(unpack(n), unpack(o)) > SAME));
  try { localStorage.setItem('capwords', JSON.stringify([...now, ...old].slice(0, 400))); } catch { /* 저장 공간이 없으면 기억하지 않음 */ }
}
const unpack = (o) => ({ ratio: o.ratio, v: o.v.map((x) => x / 1000) });

/**
 * 결과: { day, words: [{ line, text, sure, count, image, print }], cells: [{ period, col, words: [번호…] }] }
 * line: 0 과목, 1 교사, 2 장소
 */
export async function readCapture(file, { classes, periods, days, subjects, teachers }, progress) {
  progress('그림을 살펴보는 중입니다.');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('그림 파일을 열지 못했습니다. PNG나 JPG 캡처를 넣어 주세요.'); }
  const src = canvas(bmp.width, bmp.height);
  pen(src).drawImage(bmp, 0, 0);
  const [W, H] = [src.width, src.height];
  if (W * H > 4e7) throw new Error('그림이 너무 큽니다. 시간표 부분만 캡처해 주세요.');
  const px = pen(src).getImageData(0, 0, W, H).data;
  const gray = Float32Array.from({ length: W * H }, (_, i) => px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114);
  const grid = findGrid(gray, W, H, classes.length);
  if (!grid) throw new Error(`시간표의 칸을 찾지 못했습니다. 왼쪽 교시 줄부터 ${classes.length}반까지 모두 보이게, 화면을 찍은 사진이 아닌 캡처로 넣어 주세요.`);
  const { xs, ys, first, unit } = grid;

  progress('글자 읽는 도구를 준비하는 중입니다. 처음에는 조금 걸립니다.');
  const w = await loadEngine();
  // canvas를 그대로 넘기면 브라우저가 한가해질 때까지 기다리므로 바로 변환해 넘깁니다.
  const ocr = async (c) => (await w.recognize(c.toDataURL('image/png'))).data.text.trim();
  const inside = (r, c) => [xs[c].b + 2, ys[r].b + 2, xs[c + 1].a - 1, ys[r + 1].a - 1];

  // 왼쪽 줄에서 교시를 읽습니다.
  const rows = [];
  for (let r = 0; r < ys.length - 1; r++) {
    if (ys[r + 1].a - ys[r].b < 14 * unit) continue;
    const [label] = textLines(gray, W, ...inside(r, first - 1), unit);
    const raw = label ? await ocr(enlarge(src, label)) : '';
    rows.push({ r, raw, no: periodFromLabel(raw, periods) });
  }
  // 하나를 못 읽어도 위아래 교시로 채웁니다.
  const base = rows.map((x, i) => (x.no ? i - x.no : null)).filter((x) => x !== null);
  if (!base.length) throw new Error('왼쪽의 교시(예: 1(08:50))를 읽지 못했습니다. 교시 줄이 보이게 다시 캡처해 주세요.');
  const shift = middle(base);
  const good = rows.map((x, i) => ({ ...x, no: i - shift })).filter((x) => periods.some((p) => p.no === x.no));

  // 제목의 날짜
  let day = null;
  const headRow = good[0].r - 1;
  const titleEnd = headRow >= 0 ? ys[headRow].a - 1 : 0;
  if (titleEnd > 10) {
    const [x0, x1] = [Math.round(W * 0.3), Math.round(W * 0.7)];
    const t = textLines(gray, W, x0, Math.max(0, titleEnd - Math.round(40 * unit)), x1, titleEnd, unit).at(-1);
    if (t) day = dayFromTitle(await ocr(enlarge(src, t)), days);
  }

  // 같은 그림의 낱말은 한 번만 읽습니다.
  const words = [];
  const cells = [];
  for (const { r, no } of good) {
    for (let c = 0; c < classes.length; c++) {
      const at = textLines(gray, W, ...inside(r, first + c), unit).slice(0, 3).map((b, line) => {
        const image = enlarge(src, b);
        const p = print(image, b);
        let i = words.findIndex((x) => x.line === line && alike(x.print, p) > SAME);
        if (i < 0) i = words.push({ line, image, print: p, count: 0 }) - 1;
        words[i].count++;
        return i;
      });
      cells.push({ period: no, cls: classes[c], words: at });
    }
  }
  const memory = recall().map((o) => ({ ...o, print: unpack(o) }));
  for (const [i, x] of words.entries()) {
    progress(`글자를 읽는 중입니다. ${i + 1}/${words.length}`);
    const hit = memory.filter((o) => o.line === x.line).map((o) => ({ o, s: alike(o.print, x.print) })).sort((a, b) => b.s - a.s)[0];
    if (hit?.s > SAME) { Object.assign(x, { text: hit.o.text, sure: true }); continue; }
    x.raw = await ocr(x.image);
    Object.assign(x, x.line === 2 ? { text: x.raw, sure: false } : matchWord(x.raw, x.line === 0 ? knownSubjects(subjects) : teachers, x.line === 0 ? subjects : teachers));
  }
  // 번진 정도만 다른 같은 낱말을 합쳐 확인할 수를 줄입니다.
  const main = [];
  const to = words.map((x) => {
    const i = main.findIndex((y) => y.line === x.line && y.text === x.text && alike(y.print, x.print) > 0.9);
    if (i < 0) return main.push(x) - 1;
    main[i].count += x.count;
    main[i].sure &&= x.sure;
    return i;
  });
  return { day, words: main, cells: cells.map((c) => ({ ...c, words: c.words.map((i) => to[i]) })) };
}
