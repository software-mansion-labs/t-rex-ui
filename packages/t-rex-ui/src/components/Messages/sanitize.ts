import DOMPurify, { type Config } from 'dompurify';

// Second pass against a tampered feed. Mirrors bannercms sanitize/allowlist.ts,
// stricter.

export const ALLOWED_TAGS = [
  'a',
  'abbr',
  'article',
  'aside',
  'b',
  'blockquote',
  'br',
  'code',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'i',
  'img',
  'li',
  'mark',
  'nav',
  'ol',
  'p',
  'pre',
  's',
  'section',
  'small',
  'span',
  'strong',
  'style',
  'sub',
  'sup',
  'u',
  'ul',
];

export const ALLOWED_ATTR = [
  'alt',
  'aria-hidden',
  'aria-label',
  'class',
  'dir',
  'height',
  'href',
  'lang',
  'rel',
  'reversed',
  'role',
  'start',
  'style',
  'target',
  'title',
  'type',
  'value',
  'width',
  'src',
];

// CSS that could load a resource or reach outside the banner drops the whole
// style. Checked with strings, comments and uploaded files' url()s taken out,
// so text in a string can't trip it and a comment can't hide anything, and
// with escapes decoded, so they can't hide anything either. `behavior` only
// counts where a declaration starts: `.behavior:hover` is a selector.
export const FORBIDDEN_CSS =
  /url\s*\(|image-set\s*\(|@(?!media\b|keyframes\b|-webkit-keyframes\b)[a-z-]+|:host|::?slotted|expression\s*\(|(?:^|[{;])\s*behavior\s*:|-moz-binding|javascript:/i;

// A CSS escape: up to six hex digits and one optional space, or any one
// character.
export const CSS_ESCAPE = /\\(?:([0-9a-f]{1,6})[ \t\n\r\f]?|([\s\S]))/gi;
export const IDENT_CHAR = /^[A-Za-z0-9_-]$/;

// Where a feed's uploaded files live, e.g.
// "https://announcements.swmansion.com/f/".
export const assetBaseOf = (endpoint: string): string =>
  `${new URL(endpoint).origin}/f/`;

// As the server writes them: url("<asset origin>/f/…") with nothing to escape.
export const SAFE_URL = /^[A-Za-z0-9\-._~:/?#[\]@!$&*+,;=%]+$/;
export const CSS_SPACE = /[ \t\n\r\f]/;
export const CSS_NEWLINE = /[\n\r\f]/;

// Index after the string's closing quote, or -1 if it isn't closed.
const stringEnd = (css: string, start: number): number => {
  for (let i = start + 1; i < css.length; i++) {
    if (css[i] === '\\') i++;
    else if (css[i] === css[start]) return i + 1;
    else if (CSS_NEWLINE.test(css[i])) return -1;
  }
  return -1;
};

// Index after the `)` of a url() pointing at an uploaded file, or -1.
const urlEnd = (css: string, start: number, assetBase: string): number => {
  let i = start;
  while (CSS_SPACE.test(css[i] ?? '')) i++;
  let value: string;
  if (css[i] === '"' || css[i] === "'") {
    const end = stringEnd(css, i);
    if (end < 0) return -1;
    value = css.slice(i + 1, end - 1);
    i = end;
    while (CSS_SPACE.test(css[i] ?? '')) i++;
  } else {
    const close = css.indexOf(')', i);
    if (close < 0) return -1;
    value = css.slice(i, close).replace(/[ \t\n\r\f]+$/, '');
    i = close;
  }
  return css[i] === ')' && SAFE_URL.test(value) && value.startsWith(assetBase)
    ? i + 1
    : -1;
};

// The CSS with comments, strings and allowed url()s blanked, or null if one is
// unterminated or a url() points elsewhere. head-script.ts has a copy of this
// and decodeEscapes() for restored banners: change both.
const blankOut = (css: string, assetBase: string): string | null => {
  let out = '';
  let i = 0;
  while (i < css.length) {
    let end: number;
    if (css.startsWith('/*', i)) {
      const close = css.indexOf('*/', i + 2);
      end = close < 0 ? -1 : close + 2;
    } else if (css[i] === '"' || css[i] === "'") {
      end = stringEnd(css, i);
    } else if (css.slice(i, i + 4).toLowerCase() === 'url(') {
      end = urlEnd(css, i + 4, assetBase);
    } else {
      out += css[i];
      i += 1;
      continue;
    }
    if (end < 0) return null;
    out += ' ';
    i = end;
  }
  return out;
};

// An escaped character is always part of a name (`.md\\:flex`, `@\\69mport`),
// never punctuation, so it stands for itself if it's a letter, digit, "-" or
// "_", and for "_" otherwise.
const decodeEscapes = (css: string): string =>
  css.replace(CSS_ESCAPE, (_, hex: string | undefined, char: string) => {
    // 0x80 and up all become "_" below.
    const decoded = hex
      ? String.fromCharCode(Math.min(Number.parseInt(hex, 16), 0x80))
      : char;
    return IDENT_CHAR.test(decoded) ? decoded : '_';
  });

export const isSafeCss = (css: string, assetBase: string): boolean => {
  const rest = blankOut(css, assetBase);
  return rest !== null && !FORBIDDEN_CSS.test(decodeEscapes(rest));
};

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const configFor = (assetBase: string): Config => ({
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  // Only absolute https links, or uploaded files (a local delivery service is
  // plain http).
  ALLOWED_URI_REGEXP: new RegExp(
    `^(?:https://|${escapeRegExp(assetBase)})`,
    'i'
  ),
  // DOMPurify checks every other attribute against the URI pattern too; these
  // hold no URLs.
  ADD_URI_SAFE_ATTR: [
    'target',
    'rel',
    'lang',
    'dir',
    'start',
    'reversed',
    'type',
    'width',
    'height',
    'aria-label',
    'aria-hidden',
  ],
  FORCE_BODY: true,
  // It drops any element whose text looks like markup, e.g. `@media
  // (width<600px)` in a <style>. That guards HTML that gets serialized and
  // parsed again, which this fragment never is.
  SAFE_FOR_XML: false,
  RETURN_DOM_FRAGMENT: true,
  KEEP_CONTENT: true,
  CUSTOM_ELEMENT_HANDLING: {
    tagNameCheck: () => false,
    attributeNameCheck: () => false,
  },
});

// Never re-serialize the fragment into innerHTML: re-parsing enables sanitizer
// bypasses.
export const sanitizeBannerHtml = (
  html: string,
  assetBase: string
): DocumentFragment => {
  const purifier = DOMPurify(window);
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('rel', 'noopener noreferrer');
      node.setAttribute('target', '_blank');
    }
    if (node.tagName === 'IMG') {
      // Images load only from uploaded files; others lose their src and are
      // removed below.
      if (!(node.getAttribute('src') ?? '').startsWith(assetBase))
        node.removeAttribute('src');
      node.removeAttribute('srcset');
    }
    const style = node.getAttribute?.('style');
    if (style && !isSafeCss(style, assetBase)) node.removeAttribute('style');
  });
  purifier.addHook('uponSanitizeElement', (node, data) => {
    if (
      data.tagName === 'style' &&
      !isSafeCss(node.textContent ?? '', assetBase)
    ) {
      node.textContent = '';
    }
  });
  // Null when the input parses into a document without a body, e.g. one that
  // starts with <frameset>.
  const fragment = purifier.sanitize(
    html,
    configFor(assetBase)
  ) as unknown as DocumentFragment | null;
  if (!fragment) return document.createDocumentFragment();
  for (const img of Array.from(fragment.querySelectorAll('img:not([src])'))) {
    img.remove();
  }
  return fragment;
};
