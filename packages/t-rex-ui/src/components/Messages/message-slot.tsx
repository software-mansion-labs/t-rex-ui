import { type CSSProperties, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { isMsg, safeHref } from './client';
import { Divider, dividerOf } from './divider';
import { HtmlMessage } from './html-message';
import { paintedBackground } from './painted-background';
import { useMessages } from './provider';
import { takeSnapshot } from './snapshot';
import {
  colorMode,
  dismiss,
  isDismissed,
  isSafeColor,
  writeLayout,
  writeSnapshot,
} from './storage';
import type { ImageMsg, Msg, TemplateMsg } from './types';
import styles from './styles.module.css';
import { useIsoLayoutEffect } from './use-iso-layout-effect';
import {
  MAX_HEIGHT,
  slotColorVar,
  slotDividerVar,
  slotHeightVar,
  slotRadiusVar,
} from './vars';

export { MAX_HEIGHT, slotColorVar, slotHeightVar, slotRadiusVar };

const SLIDE_MS = 500;
const SLIDE_TRANSITION = `height ${SLIDE_MS}ms ease-in-out`;

const FADE_MS = 200;

const NO_HTML = { __html: '' };

const measureBar = (
  bar: HTMLElement
): { h: number; c?: string; r?: string; d?: [number, string] } => {
  const { color, radius } = paintedBackground(bar);
  // The divider is a sibling of the bar on the frame, and measured even when
  // hidden.
  const line = Array.from(bar.parentElement?.children ?? []).find((child) =>
    child.hasAttribute('data-swm-divider')
  );
  const lineStyle = line && getComputedStyle(line);
  const px = lineStyle ? Number.parseFloat(lineStyle.height) : 0;
  const d: [number, string] | undefined =
    lineStyle &&
    Number.isInteger(px) &&
    px >= 1 &&
    px <= 4 &&
    isSafeColor(lineStyle.backgroundColor)
      ? [px, lineStyle.backgroundColor]
      : undefined;
  return {
    h: bar.offsetHeight,
    d,
    c: color,
    r: radius,
  };
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;

export interface MessageSlotProps {
  slot: string;
  className?: string;
  onDismiss?: () => void;
  rememberLayout?: boolean; // default true
  layoutSlot?: string; // e.g. a rotating group's first zone
  divider?: boolean; // default true
}

export function MessageSlot({
  slot,
  className,
  onDismiss,
  rememberLayout = true,
  layoutSlot = slot,
  divider = true,
}: MessageSlotProps) {
  const context = useMessages();
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  // Height transitions are armed only after the first paint, so a reserved bar
  // shows at once.
  const [animate, setAnimate] = useState(false);
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const reserved = useRef(0);
  // A second click while the bar slides shut must not count a second
  // dismissal.
  const closedId = useRef<string | null>(null);

  const msgId = context?.variant?.slots[slot] ?? null;
  const stored = msgId ? context?.feed?.msgs[msgId] : undefined;
  const candidate = isMsg(stored) ? stored : null;
  const href = candidate ? safeHref(candidate.href) : null;
  const msg: Msg | null =
    candidate && href && candidate.kind !== 'GITHUB_README_IMAGE' && !dismissed
      ? candidate
      : null;
  const settled = Boolean(context?.settled) && hydrated;

  // Dismissal lives in localStorage, so it is only known after hydration.
  // Before paint, or a closed banner left by the previous page would flash.
  useIsoLayoutEffect(() => {
    setHydrated(true);
    if (candidate) setDismissed(isDismissed(candidate.id));
  }, [candidate]);

  useIsoLayoutEffect(() => {
    reserved.current =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          slotHeightVar(layoutSlot)
        )
      ) || 0;
    if (prefersReducedMotion()) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setAnimate(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [layoutSlot]);

  // Measured, not inherited: a top bar sits inside the sliding frame, and a
  // callout's content can grow as it loads.
  useIsoLayoutEffect(() => {
    const bar = barRef.current;
    if (!msg || !bar) {
      setBarHeight(null);
      return;
    }
    // Not getBoundingClientRect(): under CSS zoom it's already scaled, and
    // setting it as a height scales it again.
    const measure = () => setBarHeight(bar.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [msg]);

  // Remembered for the head script on the next page load.
  useIsoLayoutEffect(() => {
    if (!settled) return;
    const bar = barRef.current;
    // A preview's banner isn't what the next normal page will show.
    if (rememberLayout && !context?.previewing) {
      writeLayout(
        layoutSlot,
        msg && bar ? { ...measureBar(bar), m: colorMode(), id: msg.id } : null
      );
      if (msg && bar && context?.visit)
        writeSnapshot(layoutSlot, context.visit, takeSnapshot(bar));
    }
    document.documentElement.style.removeProperty(slotHeightVar(layoutSlot));
  }, [
    settled,
    msg,
    layoutSlot,
    rememberLayout,
    barHeight,
    context?.visit,
    context?.previewing,
  ]);

  // Space was reserved and painted before the feed: the content fades in, then
  // the cached colour and corners go. A banner that was already up on the
  // previous page just stays.
  const faded = useRef(false);
  useEffect(() => {
    const bar = barRef.current;
    const resumed = Boolean(context?.resumed) && !settled;
    if (!(settled || resumed) || !msg || !bar || faded.current) return;
    faded.current = true;
    const dropColor = () => {
      const style = document.documentElement.style;
      style.removeProperty(slotColorVar(layoutSlot));
      style.removeProperty(slotRadiusVar(layoutSlot));
      style.removeProperty(slotDividerVar(layoutSlot));
    };
    if (
      resumed ||
      reserved.current < 1 ||
      prefersReducedMotion() ||
      !bar.animate
    ) {
      dropColor();
      return;
    }
    bar
      .animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FADE_MS,
        easing: 'ease-out',
      })
      .finished?.then(dropColor, dropColor);
  }, [settled, context?.resumed, msg, layoutSlot]);

  // No banner after all: let the reserved space slide shut, then render
  // nothing.
  const empty = settled && !msg;
  useEffect(() => {
    if (!empty) {
      setCollapsed(false);
      return;
    }
    if (!animate || reserved.current < 1) {
      setCollapsed(true);
      return;
    }
    const timer = setTimeout(() => setCollapsed(true), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [empty, animate]);

  // A dismissed bar slides up before it unmounts.
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => {
      reserved.current = 0;
      setDismissed(true);
      setClosing(false);
    }, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [closing]);

  // One impression once half the banner is visible.
  useEffect(() => {
    const root = rootRef.current;
    const reporter = context?.reporter;
    if (
      !msg ||
      !root ||
      !reporter ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reporter.report('i', slot, msg.id);
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [msg, slot, context?.reporter]);

  if (!context) return null;

  const transition = animate ? SLIDE_TRANSITION : undefined;
  const reservedHeight = `var(${slotHeightVar(layoutSlot)}, 0px)`;
  const reservedColor = `var(${slotColorVar(layoutSlot)}, transparent)`;
  const reservedRadius = `var(${slotRadiusVar(layoutSlot)}, 0px)`;
  const reservedDivider = `var(${slotDividerVar(layoutSlot)}, none)`;

  // Holds the reserved space until the feed arrives, then collapses.
  if (!msg || !href) {
    if (empty && collapsed) return null;
    return (
      <div
        ref={rootRef}
        data-swm-slot={slot}
        aria-hidden="true"
        className={clsx(styles.frame, className)}
        style={{
          height: settled ? 0 : reservedHeight,
          background: reservedColor,
          borderRadius: reservedRadius,
          boxShadow: reservedDivider,
          transition,
        }}>
        {/* The head script fills this in. React doesn't look inside
            dangerouslySetInnerHTML while hydrating. */}
        {slot === layoutSlot && (
          <div
            key="snapshot"
            data-swm-snapshot={slot}
            suppressHydrationWarning
            dangerouslySetInnerHTML={NO_HTML}
          />
        )}
      </div>
    );
  }

  const report = () => context.reporter?.report('c', slot, msg.id);

  if (msg.kind === 'TOP_BAR') {
    const line = dividerOf(msg);
    const close = () => {
      if (closedId.current === msg.id) return;
      closedId.current = msg.id;
      context.reporter?.report('d', slot, msg.id);
      dismiss(msg.id);
      if (animate) setClosing(true);
      else setDismissed(true);
      onDismiss?.();
    };
    return (
      <div
        ref={rootRef}
        data-swm-slot={slot}
        aria-hidden={closing || undefined}
        className={clsx(styles.frame, className)}
        style={{
          height: closing ? 0 : (barHeight ?? reservedHeight),
          background: reservedColor,
          transition,
        }}>
        <div
          ref={barRef}
          className={styles.barInner}
          style={{ maxHeight: MAX_HEIGHT.TOP_BAR, overflow: 'hidden' }}>
          <MessageBody
            msg={msg}
            href={href}
            assetBase={context.assetBase}
            onClick={report}
          />
          {msg.dismissible && (
            <DismissButton onClick={close} color={textColor(msg)} />
          )}
        </div>
        {line && <Divider divider={line} hidden={!divider} />}
      </div>
    );
  }

  // The cached colour and corners stay behind the callout while it fades in.
  return (
    <div
      ref={rootRef}
      data-swm-slot={slot}
      className={clsx(styles.callout, className)}
      style={{ background: reservedColor, borderRadius: reservedRadius }}>
      <div ref={barRef}>
        <MessageBody
          msg={msg}
          href={href}
          assetBase={context.assetBase}
          onClick={report}
        />
      </div>
    </div>
  );
}

function MessageBody({
  msg,
  href,
  assetBase,
  onClick,
}: {
  msg: Msg;
  href: string;
  assetBase: string;
  onClick(): void;
}) {
  if (msg.mode === 'TEMPLATE') {
    return msg.kind === 'TOP_BAR' ? (
      <TemplateBar msg={msg} href={href} onClick={onClick} />
    ) : (
      <TemplateCallout msg={msg} href={href} onClick={onClick} />
    );
  }
  if (msg.mode === 'IMAGE') {
    return <ImageBanner msg={msg} href={href} onClick={onClick} />;
  }
  return (
    <HtmlMessage
      html={msg.html}
      assetBase={assetBase}
      maxHeight={
        MAX_HEIGHT[msg.kind === 'TOP_BAR' ? 'TOP_BAR' : 'CALLOUT_FRAME']
      }
      background={msg.barColor}
      onLinkClick={onClick}
    />
  );
}

const textColor = (msg: Msg) =>
  msg.mode === 'TEMPLATE' ? msg.template.colors.text : undefined;

function Badge({
  text,
  background,
  color,
}: {
  text: string;
  background: string;
  color: string;
}) {
  return (
    <span className={styles.badge} style={{ background, color }}>
      {text}
    </span>
  );
}

function Cta({ label, color }: { label: string; color: string }) {
  return (
    <span className={styles.cta} style={{ borderColor: color, color }}>
      {label} →
    </span>
  );
}

function TemplateBar({
  msg,
  href,
  onClick,
}: {
  msg: TemplateMsg;
  href: string;
  onClick(): void;
}) {
  const { template } = msg;
  const accent = template.colors.accent ?? template.colors.text;
  const style: CSSProperties = {
    background: template.colors.bg,
    color: template.colors.text,
  };
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      onClick={onClick}
      aria-label={msg.alt}
      className={clsx(styles.linkReset, styles.templateBar)}
      style={style}>
      {template.badgeText && (
        <Badge
          text={template.badgeText}
          background={accent}
          color={template.colors.bg}
        />
      )}
      <span className={styles.headline}>{template.headline}</span>
      {template.subtext && (
        <span className={styles.subtext}>{template.subtext}</span>
      )}
      {template.ctaLabel && <Cta label={template.ctaLabel} color={accent} />}
    </a>
  );
}

function TemplateCallout({
  msg,
  href,
  onClick,
}: {
  msg: TemplateMsg;
  href: string;
  onClick(): void;
}) {
  const { template } = msg;
  const accent = template.colors.accent ?? template.colors.text;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      onClick={onClick}
      aria-label={msg.alt}
      className={clsx(styles.linkReset, styles.templateCallout)}
      style={{
        background: template.colors.bg,
        color: template.colors.text,
        borderColor: template.colors.border ?? accent,
      }}>
      <span className={styles.calloutHead}>
        {template.badgeText && (
          <Badge
            text={template.badgeText}
            background={accent}
            color={template.colors.bg}
          />
        )}
        <span className={styles.calloutHeadline}>{template.headline}</span>
      </span>
      {template.subtext && (
        <span className={styles.calloutSubtext}>{template.subtext}</span>
      )}
      {template.ctaLabel && (
        <span>
          <Cta label={template.ctaLabel} color={accent} />
        </span>
      )}
    </a>
  );
}

function ImageBanner({
  msg,
  href,
  onClick,
}: {
  msg: ImageMsg;
  href: string;
  onClick(): void;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      onClick={onClick}
      className={clsx(styles.linkReset, styles.imageLink)}
      style={{ background: msg.barColor }}>
      <img
        src={msg.image.src}
        alt={msg.alt}
        width={msg.image.w}
        height={msg.image.h}
        className={styles.image}
      />
    </a>
  );
}

function DismissButton({
  onClick,
  color,
}: {
  onClick(): void;
  color?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Dismiss"
      className={styles.dismiss}
      style={{ color }}>
      ×
    </button>
  );
}
