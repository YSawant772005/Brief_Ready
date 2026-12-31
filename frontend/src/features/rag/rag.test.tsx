import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { setTransport } from '../../api/client'
import { createQueryClient } from '../../api/queries'
import type { RagAnswerView, RagOverviewView } from '../../api/types'
import { ToastProvider } from '../../components/ToastProvider'
import { RagPage } from './RagPage'

const overview: RagOverviewView = {
  total_documents: 1,
  total_chunks: 2,
  cost_stats: {
    llm_calls_saved: 4,
    rag_cache_hits: 2,
    support_auto_verified: 6,
    conflict_calls_skipped: 2,
    delta_reply_runs: 1,
  },
  documents: [
    {
      id: 'doc-1',
      title: 'Studio Payment Policy',
      source_type: 'note',
      project_id: null,
      chunk_count: 2,
      char_count: 240,
      preview: '50% deposit upfront before design kickoff.',
      created_at: '2026-12-30T10:00:00Z',
      updated_at: '2026-12-30T10:00:00Z',
    },
  ],
}

const ragAnswer: RagAnswerView = {
  query: 'What is our deposit policy?',
  answer: 'We require a 50% deposit before kickoff [1].',
  suggested_client_reply: 'We take a 50% deposit upfront to lock in your slot!',
  confidence: 'high',
  grounded: true,
  used_llm: true,
  cached: false,
  model: 'openai/gpt-oss-20b',
  citations: [
    {
      chunk_id: 'ch-1',
      document_id: 'doc-1',
      document_title: 'Studio Payment Policy',
      source_type: 'note',
      project_id: null,
      chunk_index: 0,
      score: 0.91,
      excerpt: '50% deposit upfront before design kickoff.',
    },
  ],
}

describe('RagPage', () => {
  it('renders indexed sources, indexes a new document, and displays grounded RAG answers with citations', async () => {
    const calls: { method: string; url: string }[] = []
    setTransport(async (url, init) => {
      const method = init.method ?? 'GET'
      calls.push({ method, url })
      if (url.endsWith('/rag/ask')) {
        return new Response(JSON.stringify(ragAnswer), { status: 200 })
      }
      if (url.endsWith('/rag/documents') && method === 'POST') {
        return new Response(JSON.stringify(overview.documents[0]), { status: 201 })
      }
      return new Response(JSON.stringify(overview), { status: 200 })
    })

    const queryClient = createQueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/rag']}>
            <RagPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Studio Payment Policy')).toBeInTheDocument()
    expect(screen.getByText('AI calls saved')).toBeInTheDocument()

    // Switch to $0 Fast Search mode and verify mode toggle renders cleanly
    await userEvent.click(screen.getByRole('button', { name: /Fast Search \(\$0\)/i }))
    await userEvent.click(screen.getByRole('button', { name: /AI Answer \(20B\)/i }))

    // Ask RAG
    await userEvent.type(
      screen.getByLabelText(/Ask a question across your documents/i),
      'What is our deposit policy?',
    )
    await userEvent.click(screen.getByRole('button', { name: /Ask RAG/i }))

    expect(await screen.findByText(/We require a 50% deposit before kickoff/i)).toBeInTheDocument()
    expect(screen.getByText(/91% match/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copy reply/i })).toBeInTheDocument()

    // Index a new document
    await userEvent.type(screen.getByLabelText(/Document title/i), 'Delivery SOP')
    await userEvent.type(
      screen.getByLabelText(/Content/i),
      'Standard websites launch in 2 weeks after content approval.',
    )
    await userEvent.click(screen.getByRole('button', { name: /Index into RAG/i }))

    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/rag/documents'))).toBe(true)
  })
})
