// @ts-check
const path = require('path');

const DEFAULT_ENDPOINT = 'https://announcements.swmansion.com';

/**
 * @typedef {{
 *   site: string,
 *   product: string,
 *   endpoint?: string,
 *   zones?: Partial<import('../dist/components/BannerCMS/zones').BannerCMSZones>,
 * }} BannerCMSOptions
 */

/**
 * `product` is the zone prefix: `reanimated` → `reanimated-docs-topbar-1` ….
 * BANNERCMS_URL overrides the endpoint; BANNERCMS_STAGING=true shows the
 * campaign on staging and sends no stats.
 *
 * @param {import('@docusaurus/types').LoadContext} context
 * @param {BannerCMSOptions} options
 * @returns {Promise<import('@docusaurus/types').Plugin>}
 */
async function pluginBannerCMS(context, options) {
  if (!options?.site || !options?.product) {
    throw new Error('t-rex-ui bannercms: set both `site` and `product`.');
  }
  const { defaultZones, allZones } = await import(
    '../dist/components/BannerCMS/zones.js'
  );
  const { messagesHeadScript } = await import(
    '../dist/components/Messages/head-script.js'
  );
  const zones = { ...defaultZones(options.product), ...options.zones };
  const endpoint =
    process.env.BANNERCMS_URL || options.endpoint || DEFAULT_ENDPOINT;
  if (
    !URL.canParse(endpoint) ||
    !/^https?:$/.test(new URL(endpoint).protocol)
  ) {
    throw new Error(
      `t-rex-ui bannercms: the endpoint must be an absolute http(s) URL, got "${endpoint}".`
    );
  }
  const staging = process.env.BANNERCMS_STAGING === 'true';
  const headScript = messagesHeadScript(
    allZones(zones),
    context.baseUrl,
    endpoint
  );

  return {
    name: 'docusaurus-plugin-t-rex-ui-bannercms',
    getThemePath() {
      return path.join(__dirname, 'bannercms-theme');
    },
    async contentLoaded({ actions }) {
      actions.setGlobalData({ site: options.site, endpoint, staging, zones });
    },
    injectHtmlTags() {
      // After Docusaurus's colour-mode script, which sets the data-theme it
      // reads.
      return { preBodyTags: [{ tagName: 'script', innerHTML: headScript }] };
    },
  };
}

module.exports = pluginBannerCMS;
