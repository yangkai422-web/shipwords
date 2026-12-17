import { useAccount, useCheckout } from '@shipwords/core/react/account';
import type { Product } from '@shipwords/core/site';
import { getRouteApi, Link } from '@tanstack/react-router';
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { authClient } from '~/lib/auth';
import { track } from '~/lib/track';
import { m } from '~/paraglide/messages.js';
import {
  ANCHOR_PRODUCT_ID,
  listedProducts,
  markDeviceTrialUsed,
  readDeviceTrialUsed,
  THREE_PACK_ID,
  TRIAL_PRODUCT_ID,
} from '~/site/packs';
import { openSignIn } from '~/site/sign-in';
import site from '../../site.config';

// Pricing has no page of its own: the home page #pricing section checks out directly, other entry points (nav, low credits, account, guides) open a dialog,
// so the visitor stays on the page with the stage photos intact. Each video is 10 credits; unit prices derive from credits, so change prices only in site.config.ts.

const CREDITS_PER_VIDEO = 10;
const OPEN_EVENT = 'faceriff:pricing';
/** Checkout return and cancel both land here; tool.tsx sees resume, scrolls to the generator and says the stage is intact. */
const RESUME_PATH = '/?resume=1#make';

export function openPricing(source: string) {
  track('pricing_open', { source });
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function formatPrice(product: Product) {
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: product.price.currency,
  }).format(product.price.amount / 100);
  return product.kind === 'subscription' ? `${amount}/${product.interval}` : amount;
}

export function perVideo(product: (typeof site.products)[number]) {
  const videos = product.credits / CREDITS_PER_VIDEO;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: product.price.currency }).format(
    product.price.amount / 100 / videos,
  );
}

/** Link to pricing: a dialog with JS, the home page pricing section without. */
export function PricingLink({
  className,
  source,
  children,
}: {
  className?: string;
  source: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useValidAnchor: with JS we intercept it to open the dialog; without JS the href still reaches the home page pricing section.
    <a
      href="/#pricing"
      className={className}
      onClick={(e: MouseEvent) => {
        e.preventDefault();
        openPricing(source);
      }}
    >
      {children}
    </a>
  );
}

const root = getRouteApi('__root__');

/** Every card lists the same inclusions: the tiers differ only in count, and the list shows what one video buys. */
const INCLUDES = [
  m.common_plan_include_length,
  m.common_plan_include_song,
  m.common_plan_include_people,
  m.common_plan_include_watermark,
  m.common_plan_include_expiry,
];

/** Plan names come from messages by id; name in site.config is the English fallback for unregistered ids. */
const PACK_NAMES: Record<string, () => string> = {
  video_trial: m.common_pack_video_trial,
  video_1: m.common_pack_video_1,
  video_3: m.common_pack_video_3,
  video_10: m.common_pack_video_10,
};

export const packName = (product: (typeof site.products)[number]) =>
  PACK_NAMES[product.id]?.() ?? product.name;

/** Savings per video versus the $9.88 single pack, from unit price, rounded to a percent. */
function savings(product: (typeof site.products)[number]) {
  const base = site.products.find((item) => item.id === ANCHOR_PRODUCT_ID) ?? site.products[0];
  if (product.id === ANCHOR_PRODUCT_ID || product.id === TRIAL_PRODUCT_ID) return 0;
  const unit = (p: (typeof site.products)[number]) => p.price.amount / (p.credits / CREDITS_PER_VIDEO);
  return Math.round((1 - unit(product) / unit(base)) * 100);
}

/** Plan cards + buy buttons. compact is for the dialog and skips the inclusions. An email is collected here and stored on the order. PayPal checkout still needs a signed-in session so credits can be granted. */
export function Plans({
  heading: Heading = 'h3',
  compact = false,
  source = 'section',
}: {
  heading?: 'h2' | 'h3';
  compact?: boolean;
  /** Sent with the checkout_start event: section for the home page pricing block, dialog for the dialog. */
  source?: string;
}) {
  const config = root.useLoaderData();
  const session = authClient(config.googleClientId).useSession();
  const account = useAccount();
  const { checkout, pending, error } = useCheckout();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [deviceTrialUsed, setDeviceTrialUsed] = useState(false);
  const prefilled = useRef(false);

  useEffect(() => {
    const fromAccount = session.data?.user.email;
    if (!prefilled.current && fromAccount) {
      setEmail(fromAccount);
      prefilled.current = true;
    }
  }, [session.data]);

  const trialUnavailable = Boolean(
    account.data?.unavailableProductIds?.includes(TRIAL_PRODUCT_ID) ||
      account.data?.orders.some((order) => order.productId === TRIAL_PRODUCT_ID),
  );

  useEffect(() => {
    if (readDeviceTrialUsed()) setDeviceTrialUsed(true);
  }, []);

  useEffect(() => {
    if (!trialUnavailable) return;
    markDeviceTrialUsed();
    setDeviceTrialUsed(true);
  }, [trialUnavailable]);

  const products = listedProducts({
    unavailableProductIds: [
      ...(account.data?.unavailableProductIds ?? []),
      ...(trialUnavailable ? [TRIAL_PRODUCT_ID] : []),
    ],
    deviceTrialUsed,
  });

  function buy(productId: string) {
    // After paying, return to the generator; stage photos restore from sessionStorage (tool.tsx).
    const normalized = email.trim();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setEmailError(m.common_checkout_email_invalid());
      return;
    }
    setEmailError(null);
    const start = () => {
      track('checkout_start', { product: productId, source });
      void checkout(productId, RESUME_PATH, normalized);
    };
    if (source !== 'dialog') track('pay_panel_view', { source });
    if (session.data) start();
    else openSignIn(start, 'checkout', normalized);
  }

  useEffect(() => {
    if (!error) return;
    const reason = /401|sign.?in|auth/i.test(error)
      ? 'auth_required'
      : /trial|limit|already/i.test(error)
        ? 'trial_limit'
        : /email/i.test(error)
          ? 'invalid_email'
          : /network|fetch|timeout/i.test(error)
            ? 'network'
            : 'checkout_error';
    track('checkout_failed', { reason });
  }, [error]);

  return (
    <>
      <label className="checkout-email">
        {m.common_checkout_email()}
        <input
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailError) setEmailError(null);
          }}
          placeholder={m.common_checkout_email_placeholder()}
        />
        <span className="checkout-email-note">{m.common_checkout_email_note()}</span>
      </label>
      {emailError && <p className="error">{emailError}</p>}
      <div className="plans">
        {products.map((product) => {
          const featured = product.id === THREE_PACK_ID;
          const trial = product.id === TRIAL_PRODUCT_ID;
          const save = savings(product);
          return (
            <article
              key={product.id}
              className={featured ? 'plan plan-featured' : trial ? 'plan plan-trial' : 'plan'}
            >
              {featured && <span className="plan-badge">{m.common_plan_badge()}</span>}
              {trial && <span className="plan-badge">{m.common_plan_trial_badge()}</span>}
              <Heading>{packName(product)}</Heading>
              <p className="price">{formatPrice(product)}</p>
              <p className="plan-unit">
                <span className="mono">{m.common_plan_per_video({ price: perVideo(product) })}</span>
                {save > 0 && <span className="plan-save">{m.common_plan_save({ percent: save })}</span>}
              </p>
              {trial && <p className="plan-trial-note">{m.common_plan_trial_note()}</p>}
              {!compact && (
                <ul className="plan-includes">
                  {INCLUDES.map((item) => (
                    <li key={item.name}>{item()}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className={featured ? 'plan-buy primary' : 'plan-buy'}
                disabled={pending !== null}
                onClick={() => buy(product.id)}
              >
                {pending === product.id
                  ? m.common_plan_redirecting()
                  : m.common_plan_buy({ name: packName(product) })}
              </button>
            </article>
          );
        })}
      </div>
      {error && <p className="error">{error}</p>}
    </>
  );
}

/** Payment notes under the cards: reassuring facts first, expectations squeezed into one small line. */
export function BeforeYouPay() {
  return (
    <div className="before-pay">
      <p className="plan-trust">
        <span>{m.common_pay_one_time()}</span>
        <span>{m.common_pay_refund()}</span>
        <span>{m.common_pay_secure()}</span>
      </p>
      <p className="plan-fine">
        {m.common_pay_fine()} {/* Opens in a new tab: the dialog and stage photos stay. */}
        <Link to="/refunds" target="_blank" rel="noopener">
          {m.common_pay_refund_policy()}
        </Link>
      </p>
    </div>
  );
}

export function PricingDialog() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onOpen = () => {
      dialog.current?.showModal();
      track('pay_panel_view', { source: 'dialog' });
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  function close() {
    dialog.current?.close();
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: clicking the backdrop is a mouse shortcut; keyboard users close with native Esc.
    <dialog
      ref={dialog}
      className="sign-in-dialog pricing-dialog"
      aria-labelledby="pricing-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <button type="button" className="dialog-close" aria-label={m.common_close()} onClick={close}>
        ×
      </button>
      <h2 id="pricing-title">{m.common_pricing_dialog_title()}</h2>
      <p className="muted sign-in-note">{m.common_pricing_dialog_note()}</p>
      <Plans compact source="dialog" />
      <BeforeYouPay />
    </dialog>
  );
}
