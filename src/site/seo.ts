export interface SeoArticleInput {
  title: string;
  slug: string;
  excerpt: string;
  seoTitle?: string;
  seoDescription?: string;
  category: string;
  tags: string[];
  authorName: string;
  publishedAtMs: number | null;
  updatedAtMs: number | null;
}

const DEFAULT_TITLE = 'Aldrich Magpali | QuestBridge & Common App Personal Statement Editing';
const DEFAULT_DESCRIPTION =
  'QuestBridge and Common App personal statement editing for first-generation and low-income students, by a Williams College QuestBridge Match Scholar. Affordable essay feedback, reduced-rate spots available.';

function setMeta(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute('content', content);
}

function setCanonical(href: string) {
  const el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (el) el.setAttribute('href', href);
}

export function applyArticleSeo(post: SeoArticleInput) {
  const title = (post.seoTitle && post.seoTitle.trim()) || `${post.title} — Aldrich Magpali`;
  const description = (post.seoDescription && post.seoDescription.trim()) || post.excerpt;
  const url = `${window.location.origin}${window.location.pathname}?post=${encodeURIComponent(post.slug)}`;

  document.title = title;
  setMeta('meta[name="description"]', description);
  setMeta('meta[property="og:type"]', 'article');
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[property="og:url"]', url);
  setMeta('meta[name="twitter:title"]', title);
  setMeta('meta[name="twitter:description"]', description);
  setCanonical(url);

  let jsonLd = document.getElementById('article-jsonld') as HTMLScriptElement | null;
  if (!jsonLd) {
    jsonLd = document.createElement('script');
    jsonLd.id = 'article-jsonld';
    jsonLd.type = 'application/ld+json';
    document.head.appendChild(jsonLd);
  }
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    articleSection: post.category,
    keywords: post.tags.join(', '),
    author: {
      '@type': 'Person',
      name: post.authorName,
    },
    url,
    datePublished: post.publishedAtMs
      ? new Date(post.publishedAtMs).toISOString()
      : undefined,
    dateModified: post.updatedAtMs
      ? new Date(post.updatedAtMs).toISOString()
      : undefined,
  };
  jsonLd.textContent = JSON.stringify(schema);
}

export function restoreDefaultSeo() {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  document.title = DEFAULT_TITLE;
  setMeta('meta[name="description"]', DEFAULT_DESCRIPTION);
  setMeta('meta[property="og:type"]', 'website');
  setMeta('meta[property="og:title"]', DEFAULT_TITLE);
  setMeta(
    'meta[property="og:description"]',
    'Personal statement feedback from someone who just did it — without the $10,000 price tag. Basic, Revision, and Complete tiers focused strictly on voice-first essay editing.'
  );
  setMeta('meta[property="og:url"]', baseUrl);
  setMeta('meta[name="twitter:title"]', DEFAULT_TITLE);
  setMeta(
    'meta[name="twitter:description"]',
    'Voice-first personal statement editing for first-generation and low-income students applying through Common App or QuestBridge.'
  );
  setCanonical(baseUrl);

  const jsonLd = document.getElementById('article-jsonld');
  if (jsonLd) jsonLd.remove();
}
