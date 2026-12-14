import { describe, expect, it } from 'vitest';
import site from '../site.config';
import models from '../site.models';
import { decideRender, decideUnlock } from '../src/site/render-flow';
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
