import { isSafeColor, isSafeRadius } from './storage';

const isTransparent = (color: string) =>
  color === '' || color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color);

const isSquare = (radius: string) => /^0(px)?( 0(px)?){0,3}$/.test(radius);

// Looks inside a Custom HTML shadow root too: those often take their colour
// from the site's theme.
export const paintedBackground = (
  bar: Element
): { color?: string; radius?: string } => {
  const candidates: Element[] = [];
  let element = bar.firstElementChild;
  for (let depth = 0; element && depth < 3; depth++) {
    candidates.push(element);
    for (const child of Array.from(element.shadowRoot?.children ?? [])) {
      if (child.tagName === 'STYLE') continue;
      candidates.push(child);
      if (child.firstElementChild) candidates.push(child.firstElementChild);
    }
    element = element.firstElementChild;
  }
  const painted = candidates
    .map((candidate) => getComputedStyle(candidate))
    .find(
      (style) =>
        !isTransparent(style.backgroundColor) &&
        isSafeColor(style.backgroundColor)
    );
  const radius = painted?.borderRadius ?? '';
  return {
    color: painted?.backgroundColor,
    radius:
      radius && !isSquare(radius) && isSafeRadius(radius) ? radius : undefined,
  };
};
