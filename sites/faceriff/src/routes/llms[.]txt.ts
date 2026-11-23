import { llmsTxt } from '@shipwords/core/seo';
import { createFileRoute } from '@tanstack/react-router';
import { GUIDES } from '~/site/guide';
import site from '../../site.config';

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: () =>
        llmsTxt(
          site,
          `Tiny Desk AI makes the viral "Outstanding" Tiny Desk AI video: the end of Charlie Wilson's 2023 NPR Tiny Desk performance of The Gap Band's "Outstanding", as cut on TikTok (band, big laugh close-up, sax solo, band again). Swap any 1 to 5 band members (lead vocals, sax, keys, two backing singers) for anyone (this week's losing coaches, players, celebrities, friends or yourself): tap a band member, add one photo each; spots you leave alone keep the coaches from the viral video. Start with a free 5-second, 480p watermarked preview right on the page without signing in. Full output: an about 18-second vertical 9:16 MP4 at 720p with the original song plus a silent copy, no watermark, rendered with Kuaishou Kling 4.0 in edit mode. Failed renders automatically refund credits; human review gives a result within 24 hours; a timeout gets a full refund. Price: first full video from $2.99 (one-time trial), then $9.88 per video for 1 to 5 people; packs of 3 for $24.88 and 10 for $59.88; one-time payment, credits never expire. Sign in with an email code or Google when unlocking the full video. Photos are deleted within 2 days. Independent fan tool for parody videos, not affiliated with NPR, Tiny Desk Concerts, Charlie Wilson or The Gap Band.`,
          [
            {
              title: 'Tiny Desk AI video generator',
              path: '/',
              description:
                'Swap any 1 to 5 band members in the Outstanding Tiny Desk video; free 5-second preview on the page, first full video from $2.99 ($9.88 standard, 3 for $24.88, 10 for $59.88, same price for 1 to 5 people); FAQ.',
            },
            ...GUIDES.map((guide) => ({ ...guide, title: guide.title(), description: guide.description() })),
            {
              title: 'Refund policy',
              path: '/refunds',
              description: 'Failed videos refund their credits automatically; unused packs within 14 days.',
            },
            {
              title: 'Privacy policy',
              path: '/privacy',
              description: 'Uploaded photos are deleted within 2 days.',
            },
            {
              title: 'DMCA and takedown',
              path: '/dmca',
              description: 'How to ask us to remove a video or material.',
            },
          ],
        ),
    },
  },
});
