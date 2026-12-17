/** Funnel events persisted first-party and forwarded to gtag/Umami when present. */
export const CONVERSION_EVENTS = [
  'home_view',
  'upload_photo',
  'render_click',
  'preview_submit',
  'preview_succeeded',
  'preview_play',
  'unlock_click',
  'signin_open',
  'pay_panel_view',
  'checkout_start',
  'checkout_failed',
  'pay_success',
  'gen_fail',
  'manual_review_submit',
] as const;

export type ConversionEventName = (typeof CONVERSION_EVENTS)[number];

/** Server-only events must never be accepted from the public browser /api/track endpoint. */
export const SERVER_ONLY_EVENTS = new Set<string>(['pay_success']);

const NAMES = new Set<string>(CONVERSION_EVENTS);

export function isConversionEvent(name: string): name is ConversionEventName {
  return NAMES.has(name);
}
