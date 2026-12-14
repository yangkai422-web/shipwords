import { describe, expect, it } from 'vitest';
import site from '../site.config';
import models from '../site.models';
import { classifyJobFailure, decideRender, decideUnlock } from '../src/site/render-flow';
import { BALANCE_GUARD_MAX_AGE, isBalanceInsufficient } from '../src/lib/yir-balance';
import { assignOpenSeats, isHeic, isSupportedImage } from '../src/site/image';

const base = {
  ownPhotoCount: 1,
  consent: true,
  rendering: false,
  confirmAnother: false,
};

describe('decideRender', () => {
  it('blocks a preview when no photo of yours is on the stage', () => {
    expect(decideRender({ ...base, ownPhotoCount: 0 })).toBe('need_photo');
  });

  it('asks for consent and another-job confirmation before starting a preview', () => {
    expect(decideRender({ ...base, consent: false })).toBe('need_consent');
    expect(decideRender({ ...base, rendering: true })).toBe('confirm_another');
  });

  it('starts a free preview for a signed-out visitor once a photo is on the stage', () => {
    expect(decideRender(base)).toBe('start');
  });
});

describe('decideUnlock', () => {
  const unlock = {
    signedIn: true,
    accountLoading: false,
    availableCredits: 10 as number | null,
    costCredits: 10,
  };

  it('asks signed-out visitors to sign in when unlocking, and opens packs when credits are low', () => {
    expect(decideUnlock({ ...unlock, signedIn: false, availableCredits: 0 })).toBe('sign_in');
    expect(decideUnlock({ ...unlock, availableCredits: 9 })).toBe('open_pricing');
  });

  it('spends a credit after the preview when the balance is enough', () => {
    expect(decideUnlock(unlock)).toBe('start');
  });

  it('waits for account data, then falls back to generate if the account request failed', () => {
    expect(decideUnlock({ ...unlock, accountLoading: true, availableCredits: null })).toBe(
      'wait_account',
    );
    expect(decideUnlock({ ...unlock, accountLoading: false, availableCredits: null })).toBe('start');
  });
});

describe('guest preview model', () => {
  it('allows guests to run only the free preview, with a non-zero guest quota and valid Kling 4.0 resolution', () => {
    const preview = models.find((model) => model.id === 'tiny-desk-preview');
    expect(preview?.guest).toBe(true);
    expect(preview?.effect?.preview?.resolution).toBe('720p');
    expect(preview?.effect?.segments[0]?.parameters?.resolution).toBe('720p');
    expect(models.find((model) => model.id === 'tiny-desk')?.guest).toBe(false);
    expect(site.guest.dailyPerDevice).toBeGreaterThan(0);
    expect(site.guest.dailyPerIp).toBeGreaterThan(0);
    expect(site.guest.dailySiteBudget).toBeGreaterThan(0);
  });
});

describe('image helpers', () => {
  it('accepts HEIC by type or extension and regular photos', () => {
    expect(isHeic({ type: 'image/heic', name: 'IMG_1.HEIC' })).toBe(true);
    expect(isHeic({ type: '', name: 'photo.heif' })).toBe(true);
    expect(isSupportedImage({ type: 'image/jpeg', name: 'a.jpg' })).toBe(true);
    expect(isSupportedImage({ type: '', name: 'IMG_2.heic' })).toBe(true);
    expect(isSupportedImage({ type: 'application/pdf', name: 'x.pdf' })).toBe(false);
  });

  it('assigns a batch of photos to open seats in order, up to five', () => {
    expect(assignOpenSeats(['lead', 'sax', 'keys'], ['a', 'b', 'c', 'd'])).toEqual([
      { slotId: 'lead', file: 'a' },
      { slotId: 'sax', file: 'b' },
      { slotId: 'keys', file: 'c' },
    ]);
    expect(assignOpenSeats(['lead'], [])).toEqual([]);
  });
});

describe('classifyJobFailure', () => {
  it('maps error codes to actionable user categories', () => {
    expect(classifyJobFailure('YIR_INPUT_REJECTED')).toBe('photo_rejected');
    expect(classifyJobFailure('duplicate_reference')).toBe('photo_rejected');
    expect(classifyJobFailure('swap_not_applied')).toBe('photo_rejected');
    expect(classifyJobFailure('service_busy')).toBe('busy');
    expect(classifyJobFailure('YIR_INSUFFICIENT_BALANCE')).toBe('busy');
    expect(classifyJobFailure('timeout')).toBe('timeout');
    expect(classifyJobFailure('stale')).toBe('timeout');
    expect(classifyJobFailure('something_else')).toBe('generic');
    expect(classifyJobFailure(null)).toBe('generic');
  });
});

describe('isBalanceInsufficient', () => {
  const now = 1_800_000_000_000;
  it('blocks only when a fresh snapshot is below the model cost', () => {
    expect(isBalanceInsufficient(0.5, 1.0, now - 60_000, now)).toBe(true);
    expect(isBalanceInsufficient(1.0, 1.0, now - 60_000, now)).toBe(false);
    expect(isBalanceInsufficient(5.0, 3.4, now - 60_000, now)).toBe(false);
    expect(isBalanceInsufficient(0.5, 1.0, now - BALANCE_GUARD_MAX_AGE - 1, now)).toBe(false);
    expect(isBalanceInsufficient(null, 1.0, now - 60_000, now)).toBe(false);
  });
});
