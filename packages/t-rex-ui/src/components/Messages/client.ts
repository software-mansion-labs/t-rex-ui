import type { Feed, Msg } from './types';

// Never throws: a slow or failing delivery service just means no banner.

export const FEED_TIMEOUT_MS = 3_000;

// Mirrors bannercms `packages/core/src/feed.ts`. Only Custom HTML is sanitized
// again before rendering; every other field goes into the page as it is, so a
// tampered feed must not get past.
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MSG_KINDS = ['TOP_BAR', 'CALLOUT_FRAME', 'GITHUB_README_IMAGE'];
const ANIMATIONS = ['ticker', 'flip', 'slide', 'fade'];

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isOptional = (value: unknown, check: (value: unknown) => boolean) =>
  value === undefined || check(value);
const isColor = (value: unknown) => isString(value) && HEX_COLOR.test(value);
const isHttps = (value: unknown) => isString(value) && safeHref(value) !== null;
const isSize = (value: unknown) => Number.isInteger(value) && Number(value) > 0;
// Mirrors SHOW_SECONDS in bannercms `packages/core/src/feed.ts`.
const isShowFor = (value: unknown) =>
  Number.isInteger(value) && Number(value) >= 2 && Number(value) <= 60;

const isVariant = (variant: unknown) =>
  isObject(variant) &&
  isString(variant.id) &&
  Number.isFinite(variant.position) &&
  Number.isFinite(variant.weight) &&
  Number(variant.weight) >= 0 &&
  isObject(variant.slots);

// The feed and its rotation sets. Each message is checked with isMsg where
// it's shown.
export const isFeed = (value: unknown): value is Feed => {
  if (!isObject(value)) return false;
  const feed = value as Partial<Feed>;
  return (
    feed.v === 1 &&
    Array.isArray(feed.variants) &&
    feed.variants.every(isVariant) &&
    isObject(feed.msgs) &&
    typeof feed.slotMinutes === 'number' &&
    (feed.strategy === 'RANDOM' ||
      feed.strategy === 'WEIGHTED' ||
      feed.strategy === 'ROUND_ROBIN')
  );
};

const isTemplate = (template: unknown) =>
  isObject(template) &&
  isString(template.headline) &&
  isOptional(template.badgeText, isString) &&
  isOptional(template.subtext, isString) &&
  isOptional(template.ctaLabel, isString) &&
  isString(template.preset) &&
  isObject(template.colors) &&
  isColor(template.colors.bg) &&
  isColor(template.colors.text) &&
  isOptional(template.colors.accent, isColor) &&
  isOptional(template.colors.border, isColor);

const isImage = (image: unknown) =>
  isObject(image) && isHttps(image.src) && isSize(image.w) && isSize(image.h);

// Full check of one message; one that fails is left out, not rendered.
export const isMsg = (value: unknown): value is Msg => {
  if (!isObject(value)) return false;
  const base =
    isString(value.id) &&
    Number.isInteger(value.ver) &&
    MSG_KINDS.includes(value.kind as string) &&
    isString(value.href) &&
    isString(value.alt) &&
    typeof value.dismissible === 'boolean' &&
    isOptional(value.barColor, isColor) &&
    isOptional(value.showFor, isShowFor) &&
    isOptional(value.anim, (anim) => ANIMATIONS.includes(anim as string));
  if (!base) return false;
  switch (value.mode) {
    case 'TEMPLATE':
      return isTemplate(value.template);
    case 'HTML':
      return isString(value.html);
    case 'IMAGE':
      return isImage(value.image);
    default:
      return false;
  }
};

export interface FetchFeedOptions {
  endpoint: string;
  site: string;
  path: string; // including the site's base path
  preview?: string | null;
  staging?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export const fetchFeed = async ({
  endpoint,
  site,
  path,
  preview,
  staging = false,
  timeoutMs = FEED_TIMEOUT_MS,
  signal,
}: FetchFeedOptions): Promise<Feed | null> => {
  const url = new URL(staging ? '/v1/staging/feed' : '/v1/feed', endpoint);
  url.searchParams.set('site', site);
  url.searchParams.set('path', path);
  if (preview) url.searchParams.set('preview', preview);

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const onAbort = () => timeout.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const response = await fetch(url, {
      signal: timeout.signal,
      credentials: 'omit',
      mode: 'cors',
      // Always ask the server: a CDN can stretch the feed's max-age to days,
      // and a paused campaign would stay up. Previews and staging must never
      // come from a cache.
      cache: preview || staging ? 'no-store' : 'no-cache',
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    return isFeed(json) ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};

// Re-checked in case the feed was tampered with.
export const safeHref = (href: string): string | null => {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};
