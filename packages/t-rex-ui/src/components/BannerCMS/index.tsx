import type { CSSProperties, ReactNode } from 'react';
import { useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { usePluginData } from '@docusaurus/useGlobalData';
import { MessageSlot } from '../Messages/message-slot';
import { MessagesProvider } from '../Messages/provider';
import { RotatingMessageSlots } from '../Messages/rotating-message-slots';
import { slotHeightVar } from '../Messages/vars';
import usePageType from '../../hooks/usePageType';
import type { BannerCMSZones } from './zones';
import styles from './styles.module.css';

const PLUGIN_NAME = 'docusaurus-plugin-t-rex-ui-bannercms';

export interface BannerCMSConfig {
  site: string;
  endpoint: string;
  staging: boolean; // the campaign on staging, and no stats
  zones: BannerCMSZones;
}

export const useBannerCMS = (): BannerCMSConfig | null =>
  (usePluginData(PLUGIN_NAME) as BannerCMSConfig | undefined) ?? null;

// One feed and one rotation set for all the banners on a page, so they agree.
export function BannerCMSProvider({ children }: { children: ReactNode }) {
  const config = useBannerCMS();
  const { pathname } = useLocation();
  const basePath = useBaseUrl('/');
  if (!config) return <>{children}</>;
  return (
    <MessagesProvider
      site={config.site}
      endpoint={config.endpoint}
      path={pathname}
      basePath={basePath}
      staging={config.staging}>
      {children}
    </MessagesProvider>
  );
}

export function BannerCMSTopBar() {
  const config = useBannerCMS();
  const { isLanding, isDocumentation } = usePageType();
  if (!config) return null;
  const slots = isLanding
    ? config.zones.landingTopBar
    : isDocumentation
      ? config.zones.docsTopBar
      : null;
  if (!slots?.length) return null;
  return (
    <RotatingMessageSlots
      key={slots[0]}
      slots={slots}
      className={styles.topBar}
    />
  );
}

export function BannerCMSSidebar() {
  const config = useBannerCMS();
  const { isDocumentation } = usePageType();
  const slot = config?.zones.docsSidebar;
  if (!slot || !isDocumentation) return null;
  const reserved = {
    '--sidebar-reserved': `var(${slotHeightVar(slot)}, 0px)`,
    // Sites paint the table of contents' blocks, e.g. ExecuTorch's
    // `.TOCItemsWrapper > div` for "Hire us", which would show in a rounded
    // banner's corners. Inline, so it wins.
    background: 'none',
  } as CSSProperties;
  return (
    <div style={reserved}>
      <MessageSlot slot={slot} className={styles.sidebar} />
    </div>
  );
}

// For MDX: `<InlineBanner />` where the in-content banner should show.
export function InlineBanner() {
  const config = useBannerCMS();
  const { isDocumentation } = usePageType();
  if (!config?.zones.docsInline || !isDocumentation) return null;
  return (
    <MessageSlot slot={config.zones.docsInline} className={styles.inline} />
  );
}
