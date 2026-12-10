import copyText from 'copy-text-to-clipboard';

function looksLikeHtml(text: string): boolean {
  return /^\s*<(!doctype html|html[\s>])/i.test(text);
}

async function fetchMarkdown(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }
  const text = await response.text();
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/html') || looksLikeHtml(text)) {
    throw new Error(`${url} returned an HTML page instead of Markdown`);
  }
  return text;
}

async function fetchMarkdownBlob(url: string): Promise<Blob> {
  return new Blob([await fetchMarkdown(url)], { type: 'text/plain' });
}

function canWriteClipboardItems(): boolean {
  return (
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

async function copyFetchedText(url: string): Promise<void> {
  const text = await fetchMarkdown(url);
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  if (!copyText(text)) {
    throw new Error('The browser refused to copy');
  }
}

/**
 * Must be called synchronously from the click handler: Safari only allows the clipboard
 * write while the user gesture is active, so the fetch is handed to ClipboardItem as a
 * promise instead of being awaited first.
 */
export async function copyMarkdown(url: string): Promise<void> {
  if (canWriteClipboardItems()) {
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/plain': fetchMarkdownBlob(url) }),
    ]);
    return;
  }
  await copyFetchedText(url);
}
