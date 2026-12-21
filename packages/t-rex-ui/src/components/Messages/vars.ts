// React-free, so the head script can be built at config time in Node. The head
// script sets these before first paint.

export const slotHeightVar = (slot: string) =>
  `--swm-msg-h-${slot.replace(/[^a-z0-9-]/gi, '_')}`;

export const slotColorVar = (slot: string) =>
  `--swm-msg-c-${slot.replace(/[^a-z0-9-]/gi, '_')}`;

export const slotRadiusVar = (slot: string) =>
  `--swm-msg-r-${slot.replace(/[^a-z0-9-]/gi, '_')}`;

export const slotDividerVar = (slot: string) =>
  `--swm-msg-d-${slot.replace(/[^a-z0-9-]/gi, '_')}`;

export const MAX_HEIGHT = { TOP_BAR: 160, CALLOUT_FRAME: 640 } as const;
