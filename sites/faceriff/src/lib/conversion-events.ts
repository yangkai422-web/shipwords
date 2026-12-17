import { DAY, shanghaiDay } from './admin-data';
import {
  CONVERSION_EVENTS,
  type ConversionEventName,
  isConversionEvent,
  SERVER_ONLY_EVENTS,
} from './conversion-event-names';

export { CONVERSION_EVENTS, isConversionEvent, SERVER_ONLY_EVENTS, type ConversionEventName };

const MAX_BODY = 2048;
const MAX_PROPS = 8;
const MAX_KEY = 40;
const MAX_VALUE = 120;
const KEY = /^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/;
const BLOCKED_PROP_KEYS = new Set([
  'email',
  'photo',
  'photos',
  'url',
  'upload',
  'uploads',
  'slots',
  'token',
  'secret',
  'cookie',
  'credential',
  'password',
  'authorization',
]);
const SENSITIVE_VALUE_RE = /\/files\/uploads\/|[^\s@]+@[^\s@]+\.[^\s@]+/i;

export type EventProps = Record<string, string | number | boolean>;

export function sanitizeProps(input: unknown): EventProps {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: EventProps = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PROPS) break;
    if (key.length > MAX_KEY || !KEY.test(key)) continue;
    if (BLOCKED_PROP_KEYS.has(key.toLowerCase())) continue;
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      out[key] = value;
    } else if (typeof value === 'string') {
      if (SENSITIVE_VALUE_RE.test(value)) continue;
      out[key] = value.slice(0, MAX_VALUE);
    }
  }
  return out;
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `evt_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function recordConversionEvent(
  db: D1Database,
  event: {
    name: string;
    props?: EventProps;
    dedupeKey?: string;
    now?: number;
  },
): Promise<boolean> {
  if (!isConversionEvent(event.name)) return false;
  const now = event.now ?? Date.now();
  const props = sanitizeProps(event.props ?? {});
  const dedupe =
    typeof event.dedupeKey === 'string' && event.dedupeKey.length > 0 && event.dedupeKey.length <= 120
      ? event.dedupeKey
      : null;
  try {
    const result = await db
      .prepare(
        'INSERT OR IGNORE INTO conversion_events(id,name,props,dedupe_key,created_at,day) VALUES (?,?,?,?,?,?)',
      )
      .bind(newId(), event.name, JSON.stringify(props), dedupe, now, shanghaiDay(now))
      .run();
    return (result.meta.changes ?? 0) > 0;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: 'conversion_event_failed',
        name: event.name,
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return false;
  }
}


/** Server-side pay_success: deduped by order id so webhook + return-page sync only count once. */
export async function recordPaySuccess(
  db: D1Database,
  fact: {
    orderId?: string | null;
    provider?: string;
    amount?: number;
    currency?: string;
    productId?: string | null;
  },
): Promise<boolean> {
  if (!fact.orderId || fact.orderId.length > 120) return false;
  const props: EventProps = {};
  if (fact.provider) props.provider = fact.provider;
  if (typeof fact.amount === 'number' && Number.isFinite(fact.amount)) props.amount = fact.amount;
  if (fact.currency) props.currency = fact.currency;
  if (fact.productId) props.product_id = fact.productId;
  return recordConversionEvent(db, { name: 'pay_success', props, dedupeKey: fact.orderId });
}

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/** Public POST /api/track. Returns null for every other path. Never throws. */
export async function handleTrackRequest(
  request: Request,
  env: { DB: D1Database },
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== '/api/track') return null;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { allow: 'POST, OPTIONS' } });
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { allow: 'POST, OPTIONS' } });
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: 'too_large' }, 413);
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const name = typeof body.name === 'string' ? body.name : '';
    if (!isConversionEvent(name)) return json({ error: 'unknown_event' }, 400);
    if (SERVER_ONLY_EVENTS.has(name)) return json({ error: 'server_only_event' }, 403);
    const dedupeKey = typeof body.dedupe_key === 'string' ? body.dedupe_key : undefined;
    await recordConversionEvent(env.DB, { name, props: sanitizeProps(body.props), dedupeKey });
    return json(null, 204);
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
}

export interface ConversionSnapshot {
  day: string;
  counts: { name: string; n: number; n7d: number }[];
  recent: { name: string; props: string; createdAt: number }[];
}

export async function loadConversionEvents(db: D1Database, now = Date.now()): Promise<ConversionSnapshot> {
  const day = shanghaiDay(now);
  const start7d = shanghaiDay(now - 6 * DAY);
  const [counts, counts7d, recent] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT name,count(*) n FROM conversion_events WHERE day=? GROUP BY name ORDER BY name').bind(day),
    db
      .prepare('SELECT name,count(*) n FROM conversion_events WHERE day>=? AND day<=? GROUP BY name ORDER BY name')
      .bind(start7d, day),
    db
      .prepare('SELECT name,props,created_at createdAt FROM conversion_events ORDER BY created_at DESC LIMIT 20'),
  ]);
  const byName = new Map((counts?.results ?? []).map((r) => [String(r.name), Number(r.n)]));
  const byName7d = new Map((counts7d?.results ?? []).map((r) => [String(r.name), Number(r.n)]));
  return {
    day,
    counts: CONVERSION_EVENTS.map((name) => ({
      name,
      n: byName.get(name) ?? 0,
      n7d: byName7d.get(name) ?? 0,
    })),
    recent: (recent?.results ?? []).map((r) => ({
      name: String(r.name),
      props: String(r.props ?? '{}'),
      createdAt: Number(r.createdAt),
    })),
  };
}

const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

const LABELS: Record<ConversionEventName, string> = {
  home_view: '首页加载',
  upload_photo: '选中照片',
  render_click: '点击渲染',
  preview_submit: '预览提交',
  preview_succeeded: '预览成功（页内观察）',
  preview_play: '预览首次播放',
  unlock_click: '点击解锁',
  signin_open: '打开登录',
  pay_panel_view: '看到付款',
  checkout_start: '发起支付',
  checkout_failed: '支付失败',
  pay_success: '支付成功（服务端确认）',
  gen_fail: '生成失败',
  manual_review_submit: '提交审核',
};

export function renderConversionEvents(s: ConversionSnapshot): string {
  const clock = (n: number) =>
    new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(n);
  const countRows = s.counts
    .map(
      (c) =>
        `<tr><td>${esc(LABELS[c.name as ConversionEventName] ?? c.name)}</td><td>${c.n}</td><td>${c.n7d}</td></tr>`,
    )
    .join('');
  const recentRows = s.recent.length
    ? s.recent
        .map(
          (r) =>
            `<tr><td>${esc(clock(r.createdAt))}</td><td>${esc(LABELS[r.name as ConversionEventName] ?? r.name)}</td><td>${esc(r.props)}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="3">暂无事件</td></tr>';
  return `<details class="sec"><summary>转化事件（今日 ${esc(s.day)} / 近 7 天 / 最近 20 条）</summary>
  <p class="muted">第一方事件记录（不含照片、上传路径、邮箱或支付凭据）。统计口径为事件次数，不等于独立用户数，不直接换算用户转化率。支付成功仅由服务端落账确认并按订单去重；预览成功与首次播放按任务 ID 去重。不计入访客 UV 或实时在线。</p>
  <div class="grid3"><div><h3>漏斗阶段次数</h3><div class="scroll"><table><thead><tr><th>阶段</th><th>今日</th><th>近 7 天</th></tr></thead><tbody>${countRows}</tbody></table></div></div>
  <div style="grid-column:span 2"><h3>最近 20 条</h3><div class="scroll"><table><thead><tr><th>时间</th><th>事件</th><th>属性</th></tr></thead><tbody>${recentRows}</tbody></table></div></div></div>
  </details>`;
}
