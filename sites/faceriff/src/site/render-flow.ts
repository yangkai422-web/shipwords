/**
 * Decide what the Render button should do. A free 5-second preview starts first;
 * paying to unlock the full video happens after the preview is ready.
 * Guests can start the free preview without signing in. Checkout still collects
 * an email and requires a session so credits can be granted.
 */
export type RenderDecision =
  | 'need_photo'
  | 'need_consent'
  | 'confirm_another'
  | 'start';

/** Knicks photos are display samples. Unreplaced samples keep the original performer. */
export function omitDisplayOnlyPhotos(photos: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(photos).filter(([, photo]) => !photo.startsWith('/media/knicks/')));
}

export const UPLOAD_PATH_RE = /^\/files\/uploads\/[a-z0-9_]+\.(png|jpg|webp)$/;
/** Uploaded references are deleted after 2 days; treat older snapshots as expired. */
export const SNAPSHOT_MAX_AGE_MS = 48 * 3600_000;
const MAX_STORED_SNAPSHOTS = 20;

export interface PreviewSnapshot {
  jobId: string;
  modelId: string;
  slots: Record<string, string>;
  createdAt: number;
}

export function isValidUploadPath(path: unknown): path is string {
  return typeof path === 'string' && UPLOAD_PATH_RE.test(path);
}

/** Keep only valid seat keys with valid /files/uploads/ paths; returns a fresh object or null if empty. */
export function sanitizeSnapshotSlots(
  slots: unknown,
  validSlots: readonly string[],
): Record<string, string> | null {
  if (!slots || typeof slots !== 'object' || Array.isArray(slots)) return null;
  const allowed = new Set(validSlots);
  const clean: Record<string, string> = {};
  for (const [seat, path] of Object.entries(slots as Record<string, unknown>)) {
    if (!allowed.has(seat) || !isValidUploadPath(path)) return null;
    clean[seat] = path;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

export function parsePreviewSnapshots(
  raw: string | null,
  validSlots: readonly string[],
  now = Date.now(),
): Record<string, PreviewSnapshot> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: PreviewSnapshot[] = [];
    for (const [key, item] of Object.entries(parsed as Record<string, unknown>)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const jobId = typeof rec.jobId === 'string' && rec.jobId === key && rec.jobId.length > 0 ? rec.jobId : null;
      const modelId = typeof rec.modelId === 'string' && rec.modelId.length > 0 ? rec.modelId : null;
      const createdAt = typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : null;
      if (!jobId || !modelId || createdAt == null) continue;
      if (now - createdAt > SNAPSHOT_MAX_AGE_MS) continue;
      const slots = sanitizeSnapshotSlots(rec.slots, validSlots);
      if (!slots) continue;
      valid.push({ jobId, modelId, slots, createdAt });
    }
    valid.sort((a, b) => b.createdAt - a.createdAt);
    return Object.fromEntries(valid.slice(0, MAX_STORED_SNAPSHOTS).map((s) => [s.jobId, s]));
  } catch {
    return {};
  }
}

export function savePreviewSnapshot(
  current: Readonly<Record<string, PreviewSnapshot>>,
  snapshot: PreviewSnapshot,
  validSlots: readonly string[],
  now = Date.now(),
): Record<string, PreviewSnapshot> {
  const slots = sanitizeSnapshotSlots(snapshot.slots, validSlots);
  if (!slots || !snapshot.jobId) return { ...current };
  const merged: Record<string, PreviewSnapshot> = {
    ...current,
    [snapshot.jobId]: { ...snapshot, slots },
  };
  return parsePreviewSnapshots(JSON.stringify(merged), validSlots, now);
}

export function getPreviewSnapshot(
  current: Readonly<Record<string, PreviewSnapshot>>,
  jobId: string | null | undefined,
  validSlots: readonly string[],
  now = Date.now(),
): PreviewSnapshot | null {
  if (!jobId) return null;
  const found = current[jobId];
  if (!found || now - found.createdAt > SNAPSHOT_MAX_AGE_MS) return null;
  const slots = sanitizeSnapshotSlots(found.slots, validSlots);
  if (!slots) return null;
  return { ...found, slots };
}

export function parsePendingUnlockJobId(
  raw: string | null,
  snapshots: Readonly<Record<string, PreviewSnapshot>>,
  validSlots: readonly string[],
  now = Date.now(),
): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const jobId = typeof parsed === 'string' ? parsed : null;
    return getPreviewSnapshot(snapshots, jobId, validSlots, now) ? jobId : null;
  } catch {
    return null;
  }
}

export function decideRender(input: {
  ownPhotoCount: number;
  consent: boolean;
  rendering: boolean;
  confirmAnother: boolean;
}): RenderDecision {
  if (input.ownPhotoCount <= 0) return 'need_photo';
  if (!input.consent) return 'need_consent';
  if (input.rendering && !input.confirmAnother) return 'confirm_another';
  return 'start';
}

export type UnlockDecision = 'sign_in' | 'wait_account' | 'open_pricing' | 'start';

/** After a preview is ready: require sign-in (email code / Google) first, then spend credits or open checkout. */
export function decideUnlock(input: {
  signedIn: boolean;
  accountLoading: boolean;
  availableCredits: number | null;
  costCredits: number;
}): UnlockDecision {
  if (!input.signedIn) return 'sign_in';
  if (input.accountLoading && input.availableCredits == null) return 'wait_account';
  if (input.availableCredits == null) return 'start';
  if (input.availableCredits < input.costCredits) return 'open_pricing';
  return 'start';
}

export type FailureKind = 'photo_rejected' | 'busy' | 'timeout' | 'generic';

const PHOTO_REJECTED_CODES = new Set([
  'YIR_INPUT_REJECTED',
  'content_rejected',
  'safety_blocked',
  'nsfw',
  'duplicate_reference',
  'invalid_slots',
  'swap_not_applied',
  'swap_not_applied_v2',
  'review_swap_fail',
]);

const BUSY_CODES = new Set([
  'service_busy',
  'upstream_busy',
  'YIR_RATE_LIMITED',
  'YIR_INSUFFICIENT_BALANCE',
  'dispatch_failed',
]);

const TIMEOUT_CODES = new Set(['timeout', 'stale']);

/** Map an upstream/worker error code to a user-actionable failure category. */
export function classifyJobFailure(code?: string | null): FailureKind {
  if (!code) return 'generic';
  if (PHOTO_REJECTED_CODES.has(code)) return 'photo_rejected';
  if (BUSY_CODES.has(code)) return 'busy';
  if (TIMEOUT_CODES.has(code)) return 'timeout';
  return 'generic';
}
