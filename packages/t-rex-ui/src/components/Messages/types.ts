// BannerCMS feed, v1: a "msg" is a banner, a "slot" a zone, a "variant" a
// rotation set. Mirrors bannercms packages/core/src/feed.ts.

export type RotationStrategy = 'ROUND_ROBIN' | 'RANDOM' | 'WEIGHTED';
export type MsgKind = 'TOP_BAR' | 'CALLOUT_FRAME' | 'GITHUB_README_IMAGE';

export type RotationAnimation = 'ticker' | 'flip' | 'slide' | 'fade';

export interface MsgDivider {
  color: string; // hex or var() chain
  px: number; // 1–4
}

interface MsgBase {
  id: string;
  ver: number; // bumped on every edit
  kind: MsgKind;
  href: string;
  alt: string;
  dismissible: boolean;
  barColor?: string;
  showFor?: number; // seconds
  anim?: RotationAnimation;
  divider?: MsgDivider; // top bars only
}

export interface TemplateMsg extends MsgBase {
  mode: 'TEMPLATE';
  template: {
    badgeText?: string;
    headline: string;
    subtext?: string;
    ctaLabel?: string;
    preset: string;
    colors: { bg: string; text: string; accent?: string; border?: string };
  };
}

export interface HtmlMsg extends MsgBase {
  mode: 'HTML';
  html: string; // sanitized on the server and again before rendering
}

export interface ImageMsg extends MsgBase {
  mode: 'IMAGE';
  image: { src: string; w: number; h: number };
}

export type Msg = TemplateMsg | HtmlMsg | ImageMsg;

export interface FeedVariant {
  id: string;
  position: number;
  weight: number;
  slots: Record<string, string | null>; // slot → msg id
}

export interface Feed {
  v: 1;
  strategy: RotationStrategy;
  slotMinutes: number;
  variants: FeedVariant[];
  msgs: Record<string, Msg>;
}
