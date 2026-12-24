import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function loadData() {
  const { data, error } = await sb.rpc('timetable').abortSignal(AbortSignal.timeout(10000));
  if (error) throw new Error(error.message);
  return data;
}

// 누군가 저장하면 onChange, 실시간 연결 상태가 바뀌면 onLive
export function watch(onChange, onLive) {
  sb.channel('timetable')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_state' }, onChange)
    .subscribe((status) => onLive(status === 'SUBSCRIBED'));
}

export async function api(path, body) {
  let r;
  try {
    r = await fetch(`/api/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw Object.assign(new Error('인터넷 연결을 확인한 뒤 다시 시도해 주세요. 저장되었는지는 시간표에서 확인해 주세요.'), { status: 0 });
  }
  const out = await r.json().catch(() => ({ error: '관리자 기능을 쓸 수 없는 주소입니다.' }));
  if (!r.ok) throw Object.assign(new Error(out.error || '처리하지 못했습니다.'), { status: r.status, locked: out.locked });
  return out;
}
