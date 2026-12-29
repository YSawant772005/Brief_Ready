import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useCopy } from '../components/toastContext'
import { ToastProvider } from '../components/ToastProvider'
import { copyText } from './clipboard'

function stubClipboard(writeText: (text: string) => Promise<void>) {
  vi.stubGlobal('navigator', { clipboard: { writeText } })
}

function Button() {
  const copy = useCopy()
  return <button onClick={() => copy('Questions', async () => 'the questions')}>Copy</button>
}

describe('copy', () => {
  it('announces success', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(async () => {})
    stubClipboard(writeText)
    render(
      <ToastProvider>
        <Button />
      </ToastProvider>,
    )
    await user.click(screen.getByRole('button'))
    expect(writeText).toHaveBeenCalledWith('the questions')
    expect(await screen.findByText('Questions copied')).toBeInTheDocument()
  })

  it('shows the text to select when the clipboard is refused', async () => {
    const user = userEvent.setup()
    stubClipboard(() => Promise.reject(new Error('denied')))
    render(
      <ToastProvider>
        <Button />
      </ToastProvider>,
    )
    await user.click(screen.getByRole('button'))
    expect(await screen.findByRole('textbox', { name: 'Text to copy' })).toHaveValue('the questions')
  })

  it('starts a ClipboardItem write before the text arrives', async () => {
    let release: (text: string) => void = () => {}
    const write = vi.fn(async () => {})
    vi.stubGlobal('ClipboardItem', class {})
    vi.stubGlobal('navigator', { clipboard: { write } })
    const result = copyText(() => new Promise<string>((resolve) => (release = resolve)))
    expect(write).toHaveBeenCalled()
    release('x')
    await expect(result).resolves.toEqual({ copied: true })
  })
})
