import { useEffect, useRef, useState } from 'react';
import { isMsg, safeHref } from './client';
import { Divider, dividerOf, sameDivider } from './divider';
import { MessageSlot } from './message-slot';
import { paintedBackground } from './painted-background';
import { useMessages } from './provider';
import {
  ROTATION_EASING,
  ROTATION_MS,
  rotationKeyframes,
} from './rotation-animations';
import {
  dismiss,
  isDismissed,
  readTurn,
  writeLayout,
  writeTurn,
} from './storage';
import type { MsgDivider, RotationAnimation } from './types';
import { useIsoLayoutEffect } from './use-iso-layout-effect';

export interface RotatingMessageSlotsProps {
  slots: readonly string[]; // in turn order
  className?: string;
  intervalMs?: number; // unless a banner sets its own showFor
  animation?: RotationAnimation; // unless a banner sets its own anim
}

// Keyboard focus holds a banner (spec §8.5). Focus from a mouse click doesn't:
// the link opens in a new tab and stays focused, which would stop the rotation
// until the visitor clicks elsewhere.
const hasKeyboardFocus = (element: HTMLElement | null): boolean => {
  let focused = document.activeElement;
  if (!element || !focused || !element.contains(focused)) return false;
  // Into Custom HTML's shadow root.
  while (focused.shadowRoot?.activeElement)
    focused = focused.shadowRoot.activeElement;
  try {
    return focused.matches(':focus-visible');
  } catch {
    // A browser without :focus-visible.
    return true;
  }
};

// After hover or focus lets go of a banner whose time is up.
const HOLD_BEAT_MS = 800;
// A banner carried over from the previous page stays at least this long.
const MIN_TURN_MS = 1000;
// Matches MessageSlot's slide shut.
const CLOSE_MS = 500;

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;

// Off screen rather than unmounted: waiting slots keep their measured height,
// and report no impression until shown.
const waitingStyle = {
  position: 'absolute',
  insetBlockStart: 0,
  insetInline: 0,
  transform: 'translateX(-200vw)',
  visibility: 'hidden',
} as const;

const leavingStyle = {
  position: 'absolute',
  insetBlockStart: 0,
  insetInline: 0,
} as const;

// Over the outgoing banner, which a fade leaves solid underneath. Kept inside
// the bar: the root's perspective makes it a stacking context while they
// switch.
const incomingStyle = { position: 'relative', zIndex: 1 } as const;

const dividerKey = ({ color, px }: MsgDivider) => `divider:${px}:${color}`;

// The first zone holds the bar's remembered layout, so pass the same zones to
// messagesHeadScript.
export function RotatingMessageSlots({
  slots,
  className,
  intervalMs = 6000,
  animation = 'ticker',
}: RotatingMessageSlotsProps) {
  const context = useMessages();
  const [hydrated, setHydrated] = useState(false);
  // `since` is null until the first banners are known.
  const [turn, setTurn] = useState<{ index: number; since: number | null }>({
    index: 0,
    since: null,
  });
  const [leaving, setLeaving] = useState<string | null>(null);
  const [closedOn, setClosedOn] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  const outgoing = useRef<HTMLDivElement>(null);
  const heightBefore = useRef(0);

  useIsoLayoutEffect(() => setHydrated(true), []);

  const msgOf = (slot: string) => {
    const id = context?.variant?.slots[slot];
    const msg = id ? context?.feed?.msgs[id] : undefined;
    return isMsg(msg) ? msg : undefined;
  };
  // Mirrors when MessageSlot renders nothing.
  const filled = slots.filter((slot) => {
    const msg = msgOf(slot);
    return (
      msg &&
      msg.kind !== 'GITHUB_README_IMAGE' &&
      safeHref(msg.href) &&
      !(hydrated && isDismissed(msg.id))
    );
  });
  const active =
    closedOn ?? (filled.length ? filled[turn.index % filled.length] : slots[0]);
  const activeMsg = msgOf(active);

  // Only a top bar has one, and only while its MessageSlot draws it. A closed
  // bar slides shut with its line; under reduced motion it's gone at once, so
  // its line goes with it.
  const dividerIn = (slot: string) => {
    const msg = msgOf(slot);
    const drawn = slot === closedOn ? !reducedMotion() : filled.includes(slot);
    return msg?.kind === 'TOP_BAR' && drawn ? dividerOf(msg) : null;
  };
  const divider = dividerIn(active);
  // A line both banners share stays as it is; otherwise the two cross-fade.
  const leavingDivider =
    leaving && leaving !== active ? dividerIn(leaving) : null;
  const crossFade = Boolean(leaving) && !sameDivider(leavingDivider, divider);
  const fadingOut = crossFade ? leavingDivider : null;

  // Goes on with the banner the previous page was showing, for the rest of its
  // time.
  useIsoLayoutEffect(() => {
    if (turn.since !== null || !hydrated || !filled.length) return;
    const last = readTurn(slots[0]);
    const index = last ? filled.indexOf(last.slot) : -1;
    setTurn(
      last && index >= 0
        ? { index, since: last.since }
        : { index: 0, since: Date.now() }
    );
  }, [hydrated, filled.length]);

  const advance = () => {
    heightBefore.current = root.current?.offsetHeight ?? 0;
    setLeaving(active);
    setTurn(({ index }) => ({ index: index + 1, since: Date.now() }));
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  // Only a mouse holds the bar: touch browsers leave :hover on the last tapped
  // element.
  const mouseOver = useRef(false);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const track = (over: boolean) => (event: Event) => {
      if ((event as PointerEvent).pointerType === 'mouse')
        mouseOver.current = over;
    };
    const enter = track(true);
    const leave = track(false);
    element.addEventListener('pointerenter', enter);
    element.addEventListener('pointerleave', leave);
    return () => {
      element.removeEventListener('pointerenter', enter);
      element.removeEventListener('pointerleave', leave);
    };
  }, []);

  useEffect(() => {
    const { since } = turn;
    if (closedOn || filled.length < 2 || since === null) return;
    const element = root.current;
    const showFor = (activeMsg?.showFor ?? 0) * 1000 || intervalMs;
    if (!context?.previewing) writeTurn(slots[0], { slot: active, since });
    const held = () => mouseOver.current || hasKeyboardFocus(element);
    let beat: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      clearTimeout(beat);
      beat = setTimeout(() => {
        if (!held()) advanceRef.current();
      }, HOLD_BEAT_MS);
    };
    const timer = setTimeout(
      () => {
        if (!held()) return advanceRef.current();
        element?.addEventListener('pointerleave', release);
        element?.addEventListener('focusout', release);
      },
      Math.min(showFor, Math.max(MIN_TURN_MS, since + showFor - Date.now()))
    );
    return () => {
      clearTimeout(timer);
      clearTimeout(beat);
      element?.removeEventListener('pointerleave', release);
      element?.removeEventListener('focusout', release);
    };
    // `active` restarts the timer for each banner shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    turn.since,
    closedOn,
    filled.length,
    intervalMs,
    activeMsg?.showFor,
  ]);

  // The outgoing banner keeps its end state (`fill`) until it's off screen, or
  // it shows for a frame at the end.
  useIsoLayoutEffect(() => {
    if (!leaving) return;
    const incoming = shown.current;
    const done = () => setLeaving(null);
    if (!incoming?.animate || reducedMotion()) return done();
    const height = incoming.offsetHeight;
    const { enter, leave } = rotationKeyframes(
      activeMsg?.anim ?? animation,
      height
    );
    const timing = { duration: ROTATION_MS, easing: ROTATION_EASING };
    const entering = incoming.animate(enter, timing);
    const outgoingMove = outgoing.current?.animate(leave, {
      ...timing,
      fill: 'forwards',
    });
    const after = root.current?.offsetHeight ?? 0;
    const resizing =
      heightBefore.current && after && heightBefore.current !== after
        ? root.current?.animate(
            [{ height: `${heightBefore.current}px` }, { height: `${after}px` }],
            timing
          )
        : undefined;
    // The lines are the root's last children: the outgoing one (if any), then
    // the incoming one.
    const lines = Array.from(root.current?.children ?? []).filter((element) =>
      element.hasAttribute('data-swm-divider')
    );
    const fadeOut = fadingOut
      ? lines[0]?.animate([{ opacity: 1 }, { opacity: 0 }], {
          ...timing,
          fill: 'forwards',
        })
      : undefined;
    const fadeIn =
      crossFade && divider
        ? lines[lines.length - 1]?.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            timing
          )
        : undefined;
    // Whatever the banners leave uncovered (a flip's far corners, the gap
    // between two ticking banners of different heights) shows the outgoing
    // banner's colour, not the page.
    const backdrop = root.current?.style;
    const bar =
      outgoing.current?.querySelector('[data-swm-slot]')?.firstElementChild;
    const painted = bar ? paintedBackground(bar) : {};
    if (backdrop && painted.color) {
      backdrop.backgroundColor = painted.color;
      if (painted.radius) backdrop.borderRadius = painted.radius;
    }
    entering.finished?.then(done, done);
    return () => {
      backdrop?.removeProperty('background-color');
      backdrop?.removeProperty('border-radius');
      entering.cancel?.();
      outgoingMove?.cancel?.();
      resizing?.cancel?.();
      fadeOut?.cancel?.();
      fadeIn?.cancel?.();
    };
  }, [leaving]);

  // Closing one banner closes the bar: it slides shut, then the rotator is
  // gone.
  useEffect(() => {
    if (!closedOn) return;
    const timer = setTimeout(() => setGone(true), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closedOn]);

  const close = (slot: string) => {
    for (const each of filled) {
      const msg = msgOf(each);
      if (msg) dismiss(msg.id);
    }
    writeLayout(slots[0], null);
    setLeaving(null);
    setClosedOn(slot);
  };

  if (gone) return null;

  return (
    <div
      ref={root}
      className={className}
      style={{
        position: 'relative',
        // Or a column-flex <body> squeezes the bar to 0 while it's clipped
        // (overflow: hidden zeroes min-height), and the page jumps on every
        // switch.
        flexShrink: 0,
        ...(leaving && { overflow: 'hidden', perspective: '400px' }),
      }}>
      {slots.map((slot) => {
        const isActive = slot === active;
        const isLeaving = slot === leaving && !isActive;
        return (
          <div
            key={slot}
            ref={isActive ? shown : isLeaving ? outgoing : undefined}
            style={
              isActive
                ? leaving
                  ? incomingStyle
                  : undefined
                : isLeaving
                  ? leavingStyle
                  : waitingStyle
            }
            data-swm-rotating={
              isActive ? 'active' : isLeaving ? 'leaving' : 'waiting'
            }>
            <MessageSlot
              slot={slot}
              layoutSlot={slots[0]}
              // The next page starts with this banner, so it needs its layout.
              rememberLayout={!closedOn && isActive}
              onDismiss={() => close(slot)}
              // Drawn below instead, on the root, so it doesn't move with the
              // banner.
              divider={false}
            />
          </div>
        );
      })}
      {fadingOut && <Divider key={dividerKey(fadingOut)} divider={fadingOut} />}
      {divider && <Divider key={dividerKey(divider)} divider={divider} />}
    </div>
  );
}
