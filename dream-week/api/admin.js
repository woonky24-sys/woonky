import { clearCookie, json, rpc, sameSite, sessionCookie, sessionStart, settings } from './_lib.js';

const WRITES = new Set(['save_lesson', 'delete_lesson', 'import_lessons', 'import_activities', 'apply_activity', 'edit_activity', 'delete_activity']);

export async function POST(request) {
  const cfg = settings();
  if (cfg.missing.length) return json(503, { error: `서버 설정이 끝나지 않았습니다: ${cfg.missing.join(', ')}` });
  if (!sameSite(request)) return json(403, { error: '허용되지 않은 요청입니다.' });
  const start = sessionStart(cfg, request);
  if (start === null) return json(401, { error: '관리자 접속이 끝났습니다. 비밀번호를 다시 입력해 주세요.' }, { 'set-cookie': clearCookie });
  const keep = { 'set-cookie': sessionCookie(cfg, start) };

  const { op, data = {}, rev = null } = await request.json().catch(() => ({}));
  try {
    if (op === 'touch') return json(200, { ok: true }, keep);
    if (op === 'history') return json(200, await rpc(cfg, 'admin_history', {}), keep);
    if (op === 'undo') return json(200, await rpc(cfg, 'admin_undo', { p_batch: data.batch, p_rev: rev }), keep);
    if (WRITES.has(op)) return json(200, await rpc(cfg, 'admin_apply', { p_op: op, p: data, p_rev: rev }), keep);
    return json(400, { error: '알 수 없는 요청입니다.' }, keep);
  } catch (e) {
    return json(e.status || 502, { error: e.status ? e.message : '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }, keep);
  }
}
