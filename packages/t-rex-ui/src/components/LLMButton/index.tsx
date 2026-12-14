import { useState, useRef, useEffect } from 'react';
import { useDoc, useDocsVersion } from '@docusaurus/plugin-content-docs/client';
import BrowserOnly from '@docusaurus/BrowserOnly';
import styles from './styles.module.css';
import IconCopy from '../Icon/Copy';
import IconMarkdown from '../Icon/Markdown';
import IconChatGPT from '../Icon/ChatGPT';
import IconClaude from '../Icon/Claude';
import IconChevron from '../Icon/Chevron';
import IconSuccess from '../Icon/Success';
import IconClose from '../Icon/Close';
import { copyMarkdown } from './copyMarkdown';

type CopyState = 'idle' | 'copied' | 'failed';

const COPY_LABELS: Record<CopyState, string> = {
  idle: 'Copy page',
  copied: 'Copied',
  failed: 'Copy failed',
};

function CopyStateIcon({ state }: { state: CopyState }) {
  if (state === 'copied') return <IconSuccess width={16} height={16} />;
  if (state === 'failed')
    return <IconClose width={12} height={12} strokeWidth={2} />;
  return <IconCopy size={16} />;
}

function useCopyState() {
  const [copyState, setCopyState] = useState<CopyState>('idle');

  useEffect(() => {
    if (copyState === 'idle') return undefined;
    const timer = window.setTimeout(() => setCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  return [copyState, setCopyState] as const;
}

function LLMButtonContent({ className }: { className?: string }) {
  const version = useDocsVersion();
  const { metadata } = useDoc();
  const { permalink } = metadata;

  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useCopyState();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const mdUrl = `${permalink}.md`;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!version) return null;

  const copyPage = async () => {
    try {
      await copyMarkdown(mdUrl);
      setCopyState('copied');
    } catch (err) {
      console.error('failed to copy', err);
      setCopyState('failed');
    }
  };

  const prompt = `Read from ${window.location.origin + permalink} so I can ask questions about it.`;
  const actions = [
    {
      label: 'Copy Markdown',
      icon: <IconCopy size={16} />,
      onClick: copyPage,
    },
    {
      label: 'View Markdown',
      icon: <IconMarkdown size={16} />,
      onClick: () => window.open(mdUrl, '_blank'),
    },
    {
      label: 'Open in ChatGPT',
      icon: <IconChatGPT size={16} />,
      onClick: () =>
        window.open(
          `https://chat.openai.com/?prompt=${encodeURIComponent(prompt)}`,
          '_blank'
        ),
    },
    {
      label: 'Open in Claude',
      icon: <IconClaude size={16} />,
      onClick: () =>
        window.open(
          `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
          '_blank'
        ),
    },
  ];

  return (
      <div className={styles.llmButtonBar}>
    <div
      className={`${styles.llmButtonContainer} ${className ?? ''}`}
      ref={dropdownRef}>
      <button
        className={`${styles.llmButton} ${open ? styles.active : ''}`}
        onClick={() => setOpen(!open)}
        aria-haspopup="true"
        aria-expanded={open}>
        <span className={styles.iconContainer}>
          <CopyStateIcon state={copyState} />
        </span>
        <span className={styles.labels}>
          {Object.values(COPY_LABELS).map((label) => (
            <span
              key={label}
              className={styles.hiddenLabel}
              aria-hidden="true">
              {label}
            </span>
          ))}
          <span aria-live="polite">{COPY_LABELS[copyState]}</span>
        </span>
        <IconChevron size={12} className={styles.chevron} />
      </button>

      <div className={`${styles.llmDropdown} ${open ? styles.open : ''}`}>
        {actions.map((item, idx) => (
          <div
            key={idx}
            className={styles.llmDropdownItem}
            onClick={() => {
              item.onClick();
              setOpen(false);
            }}>
            <span className={styles.iconContainer}>{item.icon}</span>
            {item.label}
          </div>
        ))}
      </div>
    </div>
    </div>
  );
}

export interface LLMButtonProps {
  className?: string;
}

export function LLMButton({ className }: LLMButtonProps) {
  return (
    <BrowserOnly>{() => <LLMButtonContent className={className} />}</BrowserOnly>
  );
}
