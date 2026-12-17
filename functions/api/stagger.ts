export interface StaggerEnv {
  SAEYON_API_TOKEN?: string;
  SAEYON_BASE_URL?: string;
}

export interface StaggerShift {
  scheduleId: string;
  /** Minutes to shift departure (e.g. +15, +30, -15, or 24h*7 for a weekday move). */
  shiftMinutes: number;
  /** Optional weekday remap 0=Sun..6=Sat; applied before the minute shift. */
  weekday?: number;
}

export interface StaggerRequest {
  shifts: StaggerShift[];
}

export interface StaggerResult {
  scheduleId: string;
  shiftMinutes: number;
  weekday?: number;
  applied: boolean;
  simulatorOnly: boolean;
  detail: string;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function isShift(value: unknown): value is StaggerShift {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.scheduleId !== 'string' || v.scheduleId.trim() === '') return false;
  if (typeof v.shiftMinutes !== 'number' || !Number.isFinite(v.shiftMinutes)) return false;
  if (Math.abs(v.shiftMinutes) > 24 * 60 * 7) return false;
  if (v.weekday !== undefined) {
    if (typeof v.weekday !== 'number' || !Number.isInteger(v.weekday) || v.weekday < 0 || v.weekday > 6) {
      return false;
    }
  }
  return true;
}

export function parseStaggerRequest(body: unknown): StaggerRequest | null {
  if (!body || typeof body !== 'object') return null;
  const shifts = (body as { shifts?: unknown }).shifts;
  if (!Array.isArray(shifts) || shifts.length === 0 || shifts.length > 200) return null;
  if (!shifts.every(isShift)) return null;
  return {
    shifts: shifts.map((s) => ({
      scheduleId: s.scheduleId.trim(),
      shiftMinutes: s.shiftMinutes,
      ...(s.weekday !== undefined ? { weekday: s.weekday } : {}),
    })),
  };
}

/** Mirrors the Saeyon schedule payload shape: PUT /api/assistant/schedules/{id}. */
export function buildStaggerUpdate(shift: StaggerShift): Record<string, unknown> {
  return {
    shiftMinutes: shift.shiftMinutes,
    ...(shift.weekday !== undefined ? { weekday: shift.weekday } : {}),
  };
}

export async function applyStagger(
  req: StaggerRequest,
  env: StaggerEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: number; body: unknown }> {
  const token = env.SAEYON_API_TOKEN;
  const base = env.SAEYON_BASE_URL?.replace(/\/$/, '');
  if (!token || !base) {
    return {
      status: 200,
      body: {
        ok: true,
        simulatorOnly: true,
        applied: false,
        results: req.shifts.map<StaggerResult>((s) => ({
          scheduleId: s.scheduleId,
          shiftMinutes: s.shiftMinutes,
          ...(s.weekday !== undefined ? { weekday: s.weekday } : {}),
          applied: false,
          simulatorOnly: true,
          detail: 'Saeyon credentials not configured; shift kept in the simulator only',
        })),
      },
    };
  }

  const results: StaggerResult[] = [];
  for (const shift of req.shifts) {
    try {
      const res = await fetchImpl(
        `${base}/api/assistant/schedules/${encodeURIComponent(shift.scheduleId)}`,
        {
          method: 'PUT',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify(buildStaggerUpdate(shift)),
        },
      );
      results.push({
        scheduleId: shift.scheduleId,
        shiftMinutes: shift.shiftMinutes,
        ...(shift.weekday !== undefined ? { weekday: shift.weekday } : {}),
        applied: res.ok,
        simulatorOnly: false,
        detail: res.ok ? 'Schedule updated' : `Saeyon rejected update (${res.status})`,
      });
      if (!res.ok) {
        return { status: 502, body: { ok: false, simulatorOnly: false, results } };
      }
    } catch {
      results.push({
        scheduleId: shift.scheduleId,
        shiftMinutes: shift.shiftMinutes,
        ...(shift.weekday !== undefined ? { weekday: shift.weekday } : {}),
        applied: false,
        simulatorOnly: false,
        detail: 'Saeyon request failed',
      });
      return { status: 502, body: { ok: false, simulatorOnly: false, results } };
    }
  }
  return { status: 200, body: { ok: true, simulatorOnly: false, applied: true, results } };
}

export const onRequestPost: PagesFunction<StaggerEnv> = async ({ request, env }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }
  const parsed = parseStaggerRequest(body);
  if (!parsed) return json({ ok: false, error: 'invalid_stagger_request' }, 400);
  try {
    const { status, body: result } = await applyStagger(parsed, env);
    const leaked =
      typeof env.SAEYON_API_TOKEN === 'string' &&
      env.SAEYON_API_TOKEN.length >= 6 &&
      JSON.stringify(result).includes(env.SAEYON_API_TOKEN);
    if (leaked) return json({ ok: false, error: 'stagger_unavailable' }, 502);
    return json(result, status);
  } catch {
    return json({ ok: false, error: 'stagger_unavailable' }, 502);
  }
};
