import { clientKey, json, rpc, same, sameSite, sessionCookie, settings } from './_lib.js';

export async function POST(request) {
  const cfg = settings();
  if (cfg.missing.length) return json(503, { error: `서버 설정이 끝나지 않았습니다: ${cfg.missing.join(', ')}` });
  if (!sameSite(request)) return json(403, { error: '허용되지 않은 요청입니다.' });
  const { pin } = await request.json().catch(() => ({}));
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return json(400, { error: '숫자 4자리를 입력해 주세요.' });
  try {
    const r = await rpc(cfg, 'login_attempt', { p_key: clientKey(cfg, request), p_ok: same(pin, cfg.pin) });
    if (r.ok) return json(200, { ok: true }, { 'set-cookie': sessionCookie(cfg) });
    if (r.locked) return json(429, { error: '비밀번호 오류가 많아 입력이 제한되었습니다.', locked: r.locked });
    return json(401, { error: `비밀번호가 맞지 않습니다. ${r.left}회 더 틀리면 10분간 입력할 수 없습니다.` });
  } catch {
    return json(502, { error: '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
}
