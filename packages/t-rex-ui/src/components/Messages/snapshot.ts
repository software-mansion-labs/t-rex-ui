import { ALLOWED_ATTR, ALLOWED_TAGS } from './sanitize';

// A tree, not HTML: parsing sanitized HTML again enables sanitizer bypasses.
export type SnapshotNode =
  | string
  | [
      tag: string,
      attributes: Record<string, string>,
      children: SnapshotNode[],
      shadow?: SnapshotNode[],
    ];

// The stored tree could have been tampered with.
export const SNAPSHOT_TAGS = [...ALLOWED_TAGS, 'button'];

// Attributes the head script keeps: the sanitizer's, which cover the bars it
// renders itself.
export const SNAPSHOT_ATTRS = ALLOWED_ATTR;

const childrenOf = (parent: ParentNode): SnapshotNode[] =>
  Array.from(parent.childNodes).flatMap((node): SnapshotNode[] => {
    if (node instanceof Text) return [node.data];
    return node instanceof Element ? [takeSnapshot(node)] : [];
  });

export const takeSnapshot = (element: Element): SnapshotNode => {
  const node: SnapshotNode = [
    element.tagName.toLowerCase(),
    Object.fromEntries(
      Array.from(element.attributes, ({ name, value }) => [name, value])
    ),
    childrenOf(element),
  ];
  if (element.shadowRoot) node.push(childrenOf(element.shadowRoot));
  return node;
};
