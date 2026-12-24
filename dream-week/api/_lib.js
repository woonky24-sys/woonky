import { createHmac, timingSafeEqual } from 'node:crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bttktgmueprewycavpwh.supabase.co';
const IDLE = 30 * 60; // 30분간 요청이 없으면 만료
const LONGEST = 12 * 60 * 60; // 계속 쓰더라도 12시간마다 다시 입력
const COOKIE = 'dw_admin';

export const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});

export function settings() {
  const pin = (process.env.ADMIN_PIN || '').trim();
  const key = (process.env.SUPABASE_SECRET_KEY || '').trim();
  const missing = [!/^\d{4}$/.test(pin) && 'ADMIN_PIN(숫자 4자리)', !key && 'SUPABASE_SECRET_KEY'].filter(Boolean);
  return { pin, key, missing };
}

const hmac = (key, text) => createHmac('sha256', key).update(text).digest('base64url');
export function same(a, b) {
  const [x, y] = [a, b].map((t) => createHmac('sha256', 'compare').update(String(t)).digest());
  return timingSafeEqual(x, y);
}

// 서명에 ADMIN_PIN이 들어가므로, 번호를 바꿔 배포하면 기존 접속은 모두 무효가 됩니다.
const signKey = ({ pin, key }) => hmac(key, `session:${pin}`);
export function sessionCookie(cfg, start = Date.now()) {
  const body = `${start}.${Date.now()}`;
  return `${COOKIE}=${body}.${hmac(signKey(cfg), body)}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${IDLE}`;
}
export const clearCookie = `${COOKIE}=; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
export function sessionStart(cfg, request) {
  const raw = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  const [start, last, sig] = (raw || '').slice(COOKIE.length + 1).split('.');
  if (!sig || !same(sig, hmac(signKey(cfg), `${start}.${last}`))) return null;
  const now = Date.now();
  if (now - Number(last) > IDLE * 1000 || now - Number(start) > LONGEST * 1000) return null;
  return Number(start);
}

// 다른 사이트에서 몰래 보낸 요청을 거절합니다.
export function sameSite(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { return new URL(origin).host === host; } catch { return false; }
}

// 인터넷 주소는 알아볼 수 없는 값으로 바꿔 횟수만 셉니다.
export function clientKey(cfg, request) {
  let ip = request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (ip.includes(':') && !ip.includes('.')) {
    const [head, tail = ''] = ip.split('::');
    const h = head.split(':').filter(Boolean); const t = tail.split(':').filter(Boolean);
    const full = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
    ip = full.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':');
  }
  return hmac(cfg.key, `ip:${ip}`);
}

export async function rpc(cfg, name, args) {
  const headers = { apikey: cfg.key, 'content-type': 'application/json' };
  if (!cfg.key.startsWith('sb_')) headers.authorization = `Bearer ${cfg.key}`; // 예전 방식의 키
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(15000),
  });
  const body = await r.json().catch(() => null);
  if (r.ok) return body;
  // 우리가 직접 쓴 안내문(P0001, PT409)만 화면에 전달합니다.
  const known = ['P0001', 'PT409'].includes(body?.code);
  if (!known) console.error('supabase', name, r.status, body?.code, body?.message);
  const err = new Error(known ? body.message : '저장하지 못했습니다. 입력한 내용을 확인하고 다시 시도해 주세요.');
  err.status = body?.code === 'PT409' ? 409 : known ? 400 : 502;
  throw err;
}
