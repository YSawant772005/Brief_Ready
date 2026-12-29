export type CopyResult = { copied: true } | { copied: false; text: string }

/**
 * Call directly from a click handler. Safari only allows a clipboard write that starts inside the
 * click, so the write begins before the text has arrived.
 */
export async function copyText(getText: () => Promise<string>): Promise<CopyResult> {
  const pending = getText()
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const blob = pending.then((text) => new Blob([text], { type: 'text/plain' }))
      blob.catch(() => {})
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      return { copied: true }
    } catch {
      // Refused or unsupported: fall through to writeText.
    }
  }
  const text = await pending
  try {
    await navigator.clipboard.writeText(text)
    return { copied: true }
  } catch {
    return { copied: false, text }
  }
}

export function downloadFile(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
