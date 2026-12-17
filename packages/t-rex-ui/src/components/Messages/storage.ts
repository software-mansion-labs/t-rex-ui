import { isFeed } from './client';
import type { SnapshotNode } from './snapshot';
import type { Feed } from './types';

export const PREVIEW_PARAM = 'swm-preview';
export const PREVIEW_KEY = 'swm.msg.preview';
const dismissedKey = (msgId: string) => `swm.msg.dismissed.${msgId}`;
export const layoutKey = (slot: string) => `swm.msg.layout.${slot}`;

// Storage can throw (privacy modes, full quota); never break the page.
const safely = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const isDismissed = (msgId: string): boolean =>
  safely(() => localStorage.getItem(dismissedKey(msgId)) === '1', false);

export const dismiss = (msgId: string): void =>
  safely(() => localStorage.setItem(dismissedKey(msgId), '1'), undefined);

export type ColorMode = 'light' | 'dark';

// After a day the bar waits for the feed again.
export const LAYOUT_TTL_MS = 86_400_000;

// Hex or rgb()/rgba() only: it ends up in a CSS variable on the page.
export const SAFE_COLOR_SOURCE =
  '^(#[0-9a-f]{3,8}|rgba?\\(\\s*[\\d.]+%?\\s*(,\\s*[\\d.]+%?\\s*){2,3}\\))$';
const safeColor = new RegExp(SAFE_COLOR_SOURCE, 'i');
export const isSafeColor = (value: string): boolean => safeColor.test(value);

export const SAFE_RADIUS_SOURCE = '^\\d+(\\.\\d+)?px( \\d+(\\.\\d+)?px){0,3}$';
const safeRadius = new RegExp(SAFE_RADIUS_SOURCE);
export const isSafeRadius = (value: string): boolean => safeRadius.test(value);

// The page's own data-theme wins over the system's.
export const colorMode = (): ColorMode => {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') return theme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
};

// What the head script paints before the feed arrives.
export interface SlotLayout {
  h: number; // height, px
  c?: string; // colour
  r?: string; // corner radius
  d?: [number, string]; // divider: px, colour
  m?: ColorMode; // c and d are painted only in this mode
  id: string; // msg shown, so a dismissed one reserves nothing
  t: number; // written at, ms
}

export const readLayout = (slot: string, now = Date.now()): SlotLayout | null =>
  safely(() => {
    const raw = localStorage.getItem(layoutKey(slot));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<SlotLayout>;
    return typeof value.h === 'number' &&
      typeof value.id === 'string' &&
      typeof value.t === 'number' &&
      now - value.t <= LAYOUT_TTL_MS
      ? (value as SlotLayout)
      : null;
  }, null);

export const writeLayout = (
  slot: string,
  layout: Omit<SlotLayout, 't'> | null
): void =>
  safely(() => {
    if (layout)
      localStorage.setItem(
        layoutKey(slot),
        JSON.stringify({ ...layout, t: Date.now() })
      );
    else {
      localStorage.removeItem(layoutKey(slot));
      localStorage.removeItem(snapshotKey(slot));
      sessionStorage.removeItem(snapshotKey(slot));
    }
  }, undefined);

// A pause this long ends the visit.
export const VISIT_TTL_MS = 30 * 60_000;

// Shared by tabs, so a link opened in a new one keeps the visit's banners.
export interface Visit {
  feed: Feed;
  variant: string | null;
}

// Zones match by path, and only the server knows how. The first path segment is
// a good guess: docs pages share their banners, while the home page and
// /pricing may not.
export const visitSection = (path: string, basePath = '/'): string => {
  const base = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const start = `${path}/`.startsWith(base) ? base.length : 1;
  return path.slice(start).split('/')[0];
};

export const visitKey = (site: string, path: string, basePath?: string) =>
  `swm.msg.visit.${site}/${visitSection(path, basePath)}`;
const turnKey = (slot: string) => `swm.msg.turn.${slot}`;

type StorageName = 'localStorage' | 'sessionStorage';

const readFresh = <T>(
  key: string,
  storage: StorageName = 'localStorage'
): T | null =>
  safely(() => {
    const raw = window[storage].getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as T & { t?: number };
    return typeof value.t === 'number' && Date.now() - value.t <= VISIT_TTL_MS
      ? value
      : null;
  }, null);

const writeFresh = (
  key: string,
  value: object,
  storage: StorageName = 'localStorage'
): void =>
  safely(
    () =>
      window[storage].setItem(key, JSON.stringify({ ...value, t: Date.now() })),
    undefined
  );

export const readVisit = (
  site: string,
  path: string,
  basePath?: string
): Visit | null => {
  const visit = readFresh<Visit>(visitKey(site, path, basePath));
  return visit && isFeed(visit.feed) ? visit : null;
};

export const writeVisit = (
  site: string,
  path: string,
  visit: Visit,
  basePath?: string
): void => writeFresh(visitKey(site, path, basePath), visit);

export interface Turn {
  slot: string;
  since: number;
}

export const readTurn = (group: string): Turn | null => {
  // The tab's own turn first: other open tabs switch banners too.
  const turn =
    readFresh<Turn>(turnKey(group), 'sessionStorage') ??
    readFresh<Turn>(turnKey(group));
  return turn && typeof turn.since === 'number' ? turn : null;
};

export const writeTurn = (group: string, turn: Turn): void => {
  writeFresh(turnKey(group), turn, 'sessionStorage');
  writeFresh(turnKey(group), turn);
};

export const snapshotKey = (slot: string) => `swm.msg.snapshot.${slot}`;

export const writeSnapshot = (
  slot: string,
  visit: string,
  node: SnapshotNode
): void => {
  const snapshot = { v: visit, n: node };
  writeFresh(snapshotKey(slot), snapshot, 'sessionStorage');
  writeFresh(snapshotKey(slot), snapshot);
};

export const hasPreviewToken = (): boolean =>
  safely(
    () =>
      new URL(window.location.href).searchParams.has(PREVIEW_PARAM) ||
      sessionStorage.getItem(PREVIEW_KEY) !== null,
    false
  );

// Off the URL, so it can't leak via Referer.
export const takePreviewToken = (): string | null =>
  safely(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get(PREVIEW_PARAM);
    if (fromUrl) {
      sessionStorage.setItem(PREVIEW_KEY, fromUrl);
      url.searchParams.delete(PREVIEW_PARAM);
      window.history.replaceState(window.history.state, '', url.href);
      return fromUrl;
    }
    return sessionStorage.getItem(PREVIEW_KEY);
  }, null);

export const endPreview = (): void =>
  safely(() => sessionStorage.removeItem(PREVIEW_KEY), undefined);
