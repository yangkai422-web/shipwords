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
