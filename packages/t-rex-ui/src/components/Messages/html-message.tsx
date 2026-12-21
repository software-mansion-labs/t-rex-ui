import { type CSSProperties, useRef } from 'react';
import { sanitizeBannerHtml } from './sanitize';
import { useIsoLayoutEffect } from './use-iso-layout-effect';

// Paint containment clips the snippet's `position: fixed` to the banner.
export function HtmlMessage({
  html,
  assetBase,
  maxHeight,
  background,
  onLinkClick,
}: {
  html: string;
  assetBase: string;
  maxHeight: number;
  background?: string;
  onLinkClick?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onLinkClickRef = useRef(onLinkClick);
  onLinkClickRef.current = onLinkClick;

  // Before paint, or the banner blinks when it replaces the previous page's.
  useIsoLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    root.replaceChildren(sanitizeBannerHtml(html, assetBase));
    const onClick = (event: Event) => {
      const link = event
        .composedPath()
        .find(
          (node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement
        );
      if (link?.href) onLinkClickRef.current?.();
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [html, assetBase]);

  const wrapper: CSSProperties = {
    contain: 'paint',
    overflow: 'hidden',
    maxHeight,
    position: 'relative',
    background,
  };
  return (
    <div style={wrapper}>
      <div ref={hostRef} />
    </div>
  );
}
