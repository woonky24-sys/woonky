import { clearCookie, json } from './_lib.js';

export const POST = () => json(200, { ok: true }, { 'set-cookie': clearCookie });
