import type { Msg, MsgDivider } from './types';
import styles from './styles.module.css';

const MAX_LENGTH = 200;
const MAX_DEPTH = 4;
// CSS whitespace only, not JS `\s`, which also matches characters CSS doesn't
// skip.
const WS_CHARS = ' \\t\\n\\r\\f';
const HEX =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/y;
const VAR_OPEN = new RegExp(
  `var\\([${WS_CHARS}]*(--[a-zA-Z0-9_-]+)[${WS_CHARS}]*`,
  'y'
);
const WS = new RegExp(`[${WS_CHARS}]*`, 'y');
const CSS_WS = /^[ \t\n\r\f]+|[ \t\n\r\f]+$/g;

// Hex or a var() chain only, so it's safe in a CSS custom property. Copy of
// isDividerColor in bannercms packages/core/src/color.ts; keep the two in step.
export function isDividerColor(value: string): boolean {
  if (value.length > MAX_LENGTH) return false;
  const input = value.replace(CSS_WS, '');
  let pos = 0;

  const match = (re: RegExp): RegExpExecArray | null => {
    re.lastIndex = pos;
    const m = re.exec(input);
    if (m) pos = re.lastIndex;
    return m;
  };

  const colour = (depth: number): boolean => {
    if (match(HEX)) return true;
    if (depth > MAX_DEPTH || !match(VAR_OPEN)) return false;
    if (input[pos] === ',') {
      pos += 1;
      match(WS);
      if (!colour(depth + 1)) return false;
      match(WS);
    }
    if (input[pos] !== ')') return false;
    pos += 1;
    return true;
  };

  return colour(1) && pos === input.length;
}

const TEMPLATE_PX = 2;

const isPx = (px: unknown): px is number =>
  typeof px === 'number' && Number.isInteger(px) && px >= 1 && px <= 4;

export function dividerOf(msg: Msg): MsgDivider | null {
  const own = msg.divider;
  if (
    own &&
    isPx(own.px) &&
    typeof own.color === 'string' &&
    isDividerColor(own.color)
  ) {
    return { color: own.color, px: own.px };
  }
  if (msg.mode === 'TEMPLATE') {
    const border = msg.template.colors.border;
    if (typeof border === 'string' && isDividerColor(border)) {
      return { color: border, px: TEMPLATE_PX };
    }
  }
  return null;
}

export function sameDivider(
  a: MsgDivider | null,
  b: MsgDivider | null
): boolean {
  return a === b || (!!a && !!b && a.color === b.color && a.px === b.px);
}

// On the bar's fixed frame, so it stays still while banners change.
export function Divider({
  divider,
  hidden,
}: {
  divider: MsgDivider;
  hidden?: boolean;
}) {
  return (
    <div
      data-swm-divider=""
      aria-hidden="true"
      className={styles.divider}
      style={{
        height: divider.px,
        backgroundColor: divider.color,
        visibility: hidden ? 'hidden' : undefined,
      }}
    />
  );
}
