// @ts-check
const path = require('path');

/**
 * @param {import('@docusaurus/types').LoadContext} _context
 * @param {{ llms?: boolean | object, collapsibleSidebar?: boolean, landingPage?: boolean, bannercms?: object }} options
 * @returns {import('@docusaurus/types').Preset}
 */
function presetTRexUI(_context, options = {}) {
  const {
    llms = true,
    collapsibleSidebar = false,
    landingPage = true,
    bannercms,
  } = options;

  /** @type {import('@docusaurus/types').PluginConfig[]} */
  const plugins = [];
  if (llms !== false) {
    // currently nothing, in the future we might want to add some personalisation, like which LLM provider to use etc.
    const llmsOptions = typeof llms === 'object' ? llms : {};
    plugins.push(
      /** @type {import('@docusaurus/types').PluginConfig} */ ([
        require.resolve('./plugin/index.js'),
        llmsOptions,
      ])
    );
  }

  /** @type {import('@docusaurus/types').PluginConfig[]} */
  const themes = [
    /** @type {import('@docusaurus/types').PluginConfig} */ ([
      path.join(__dirname, 'theme.cjs'),
      { showLLMButton: llms !== false, collapsibleSidebar, landingPage },
    ]),
  ];
  // A theme, not a plugin: a preset's plugins load before its themes, so its
  // Layout/Provider would sit under theme-classic's and never be used.
  if (bannercms) {
    themes.push(
      /** @type {import('@docusaurus/types').PluginConfig} */ ([
        require.resolve('./plugin/bannercms.cjs'),
        bannercms,
      ])
    );
  }

  return {
    themes,
    plugins,
  };
}

module.exports = presetTRexUI;
