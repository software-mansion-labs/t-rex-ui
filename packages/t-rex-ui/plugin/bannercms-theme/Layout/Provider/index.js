import { createElement } from 'react';
import LayoutProvider from '@theme-init/Layout/Provider';
import { BannerCMSProvider } from '@swmansion/t-rex-ui';

// Layout/Provider, not Layout: from a theme, `@theme-init/Layout` is
// Docusaurus's bare fallback. No JSX: a site that lists this plugin itself may
// not transpile files in node_modules.
export default function LayoutProviderWrapper({ children }) {
  return createElement(
    LayoutProvider,
    null,
    createElement(BannerCMSProvider, null, children)
  );
}
