// @ts-check
const path = require('path');

/**
 * @param {import('@docusaurus/types').LoadContext} _context
 * @param {{ showLLMButton?: boolean, collapsibleSidebar?: boolean, landingPage?: boolean }} options
 * @returns {import('@docusaurus/types').Plugin}
 */
function pluginTRexUITheme(_context, options = {}) {
  const { showLLMButton = true, collapsibleSidebar = false, landingPage = true } = options;
  return {
    name: 'docusaurus-plugin-t-rex-ui-theme',
    getThemePath() {
      return path.join(__dirname, 'theme');
    },
    async contentLoaded({ actions }) {
      actions.setGlobalData({ showLLMButton, collapsibleSidebar, landingPage });
    },
  };
}

module.exports = pluginTRexUITheme;
