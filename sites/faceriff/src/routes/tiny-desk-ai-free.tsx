import { pageHead } from '@shipwords/core/seo';
import { createFileRoute, Link } from '@tanstack/react-router';
import { m } from '~/paraglide/messages.js';
import { Faq, type FaqItem, faqJsonLd, GuidePage } from '~/site/guide';
import { getAnchorProduct, getProduct, THREE_PACK_ID, TRIAL_PRODUCT_ID } from '~/site/packs';
import { formatPrice, packName, perVideo } from '~/site/pricing';
import site from '../../site.config';

// Free and comparison page: targets "tiny desk ai free", "free online" and "best tiny desk ai generator".
// Explains what free routes can do, highlights FaceRiff's free 5-second preview and first full video from $2.99, and compares paid generators.

const PATH = '/tiny-desk-ai-free';
const ANCHOR_PRICE = formatPrice(getAnchorProduct());
const TRIAL_PRICE = formatPrice(getProduct(TRIAL_PRODUCT_ID));
const MULTI_PACKS = [getProduct(THREE_PACK_ID), getProduct('video_10')];

const freeOptions = () => [
  {
    name: m.guides_free_capcut_name(),
    can: m.guides_free_capcut_can(),
    cannot: m.guides_free_capcut_cannot(),
  },
  {
    name: m.guides_free_credits_name(),
    can: m.guides_free_credits_can(),
    cannot: m.guides_free_credits_cannot(),
  },
  { name: m.guides_free_diy_name(), can: m.guides_free_diy_can(), cannot: m.guides_free_diy_cannot() },
];

// Competitor data: the competitor table in the README plus the key competitor breakdowns.
const generators = () => [
  {
    name: site.name,
    people: m.guides_free_gen_us_people(),
    quality: '720p',
    price: m.guides_free_gen_us_price({ trial: TRIAL_PRICE }),
    free: m.guides_free_gen_us_free(),
    song: m.guides_free_gen_song_silent(),
  },
  {
    name: m.guides_free_gen_tinydeskai_video(),
    people: m.guides_free_gen_tinydeskai_video_people(),
    quality: '480p',
    price: '$9.99',
    free: m.guides_free_gen_no(),
    song: m.guides_free_gen_song_silent(),
  },
  {
    name: m.guides_free_gen_seadanse(),
    people: m.guides_free_gen_seadanse_people(),
    quality: '480p–1080p',
    price: '$9.90 (720p)',
    free: m.guides_free_gen_no(),
    song: m.guides_free_gen_song(),
  },
  {
    name: m.guides_free_gen_outstandingtinydeskai(),
    people: '1–5',
    quality: '480p–1080p',
    price: m.guides_free_gen_outstandingtinydeskai_price(),
    free: m.guides_free_gen_no(),
    song: m.guides_free_gen_not_stated(),
  },
  {
    name: m.guides_free_gen_tinydeskaivideo_org(),
    people: '1–5',
    quality: '480p / 720p',
    price: '$9.99 / $14.99',
    free: m.guides_free_gen_no(),
    song: m.guides_free_gen_tinydeskaivideo_org_song(),
  },
  {
    name: m.guides_free_gen_tinydeskai_xyz(),
    people: '1',
    quality: '480p',
    price: '$9.90',
    free: m.guides_free_gen_no(),
    song: m.guides_free_gen_not_stated(),
  },
  {
    name: m.guides_free_gen_summrs(),
    people: m.guides_free_gen_summrs_people(),
    quality: '720p',
    price: m.guides_free_gen_summrs_price(),
    free: m.guides_free_gen_summrs_free(),
    song: m.guides_free_gen_not_stated(),
  },
];

const faq = (): FaqItem[] => [
  {
    q: m.guides_free_faq1_q(),
    a: m.guides_free_faq1_a({ site: site.name, trial: TRIAL_PRICE, price: ANCHOR_PRICE }),
  },
  { q: m.guides_free_faq2_q(), a: m.guides_free_faq2_a() },
  { q: m.guides_free_faq3_q(), a: m.guides_free_faq3_a({ trial: TRIAL_PRICE, price: ANCHOR_PRICE }) },
  {
    q: m.guides_free_faq4_q(),
    a: m.guides_free_faq4_a({ site: site.name, trial: TRIAL_PRICE, price: ANCHOR_PRICE }),
  },
  {
    q: m.guides_free_faq5_q(),
    a: m.guides_free_faq5_a({
      packs: MULTI_PACKS.map((p) => m.guides_free_faq5_pack({ name: packName(p), price: formatPrice(p) })).join(
        m.guides_free_faq5_pack_or(),
      ),
    }),
  },
];

export const Route = createFileRoute('/tiny-desk-ai-free')({
  head: () =>
    pageHead(site, {
      title: m.guides_free_meta_title(),
      description: m.guides_free_meta_description(),
      path: PATH,
      jsonLd: [faqJsonLd(faq())],
    }),
  component: FreePage,
});

function FreePage() {
  const checked = m.guides_free_checked();
  return (
    <GuidePage
      path={PATH}
      title={m.guides_free_title()}
      updated={checked}
      intro={<p>{m.guides_free_intro({ site: site.name, trial: TRIAL_PRICE, price: ANCHOR_PRICE })}</p>}
    >
      <h2>{m.guides_free_options_heading()}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{m.guides_free_options_col_option()}</th>
              <th>{m.guides_free_options_col_can()}</th>
              <th>{m.guides_free_options_col_cannot()}</th>
            </tr>
          </thead>
          <tbody>
            {freeOptions().map((option) => (
              <tr key={option.name}>
                <td>{option.name}</td>
                <td>{option.can}</td>
                <td>{option.cannot}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {m.guides_free_diy_before()}{' '}
        <Link to="/how-to-make-outstanding-tiny-desk-ai-video">{m.guides_free_diy_link()}</Link>
        {m.guides_free_diy_after()}
      </p>

      <h2>{m.guides_free_compare_heading()}</h2>
      <p className="muted mono">{m.guides_free_compare_checked({ date: checked })}</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{m.guides_free_compare_col_generator()}</th>
              <th>{m.guides_free_compare_col_people()}</th>
              <th>{m.guides_free_compare_col_quality()}</th>
              <th>{m.guides_free_compare_col_price()}</th>
              <th>{m.guides_free_compare_col_free()}</th>
              <th>{m.guides_free_compare_col_audio()}</th>
            </tr>
          </thead>
          <tbody>
            {generators().map((g) => (
              <tr key={g.name}>
                <td>{g.name === site.name ? <strong>{g.name}</strong> : g.name}</td>
                <td>{g.people}</td>
                <td>{g.quality}</td>
                <td className="mono">{g.price}</td>
                <td>{g.free}</td>
                <td>{g.song}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{m.guides_free_cheaper_heading()}</h2>
      <ul>
        <li>{m.guides_free_cheaper_people({ trial: TRIAL_PRICE, price: ANCHOR_PRICE })}</li>
        <li>{m.guides_free_cheaper_packs({ price: perVideo(getProduct(THREE_PACK_ID)) })}</li>
        <li>{m.guides_free_cheaper_not()}</li>
      </ul>
      <p>
        {m.guides_free_pricing_before()}
        <a href="/#pricing">{m.guides_free_pricing_link()}</a>
        {m.guides_free_pricing_after()}
      </p>

           <p className="muted">
        More AI video tools are listed on{' '}
        <a href="https://aidirs.org" target="_blank" rel="noopener">AIDirs</a>.
      </p>

      <Faq title={m.guides_free_faq_title()} items={faq()} />
    </GuidePage>
  );
}
