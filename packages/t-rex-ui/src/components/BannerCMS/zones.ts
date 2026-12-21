// React-free: also used at config time to list the zones for the head script.

export interface BannerCMSZones {
  landingTopBar: string[];
  docsTopBar: string[];
  docsSidebar: string | null;
  docsInline: string | null;
}

// The naming from BannerCMS docs/sites-and-zones.md.
export const defaultZones = (product: string): BannerCMSZones => ({
  landingTopBar: [1, 2, 3].map((n) => `${product}-landing-topbar-${n}`),
  docsTopBar: [1, 2, 3].map((n) => `${product}-docs-topbar-${n}`),
  docsSidebar: `${product}-docs-sidebar`,
  docsInline: `${product}-docs-inline`,
});

export const allZones = (zones: BannerCMSZones): string[] =>
  [
    ...zones.landingTopBar,
    ...zones.docsTopBar,
    zones.docsSidebar,
    zones.docsInline,
  ].filter((zone): zone is string => Boolean(zone));
