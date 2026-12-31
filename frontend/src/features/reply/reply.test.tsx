import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { setTransport } from '../../api/client'
import { bakeryProject } from '../../api/mock/bakery'
import { renderProject } from '../../test/render'
import { ClientReply } from './ReplyPage'

let sent: { url: string; body: unknown }[] = []

beforeEach(() => {
  sent = []
})

describe('1-to-1 client conversation', () => {
  it('shows the original client bubble and submits a reply from the bottom chat composer', async () => {
    const project = bakeryProject()
    setTransport(async (url, init) => {
      if (url.endsWith('/rag-context')) {
        return new Response(JSON.stringify([]), { status: 200 })
      }
      sent.push({ url, body: init.body ? JSON.parse(init.body as string) : null })
      return new Response(
        JSON.stringify({
          ...project,
          request_text: `${project.request_text}\n\n--- Client reply ---\nLaunch by 20 March 2027.`,
        }),
        { status: 202 },
      )
    })

    renderProject(project, (p) => <ClientReply project={p} />)
    expect(screen.getByText('BriefReady Buddy')).toBeInTheDocument()
    expect(screen.getByText(/Client · Original message/i)).toBeInTheDocument()

    const submit = screen.getByRole('button', { name: /Send reply/i })
    expect(submit).toBeDisabled()

    await userEvent.type(screen.getByLabelText('Client reply'), 'Launch by 20 March 2027.')
    expect(submit).toBeEnabled()
    await userEvent.click(submit)

    expect(sent[0]).toEqual({
      url: `/api/v1/projects/${project.id}/reply`,
      body: { reply_text: 'Launch by 20 March 2027.' },
    })
  })

  it('highlights reply-triggered follow-up questions in the buddy chat bubble', () => {
    const project = bakeryProject()
    const replyText = 'Maybe add online booking later.'
    project.request_text = `${project.request_text}\n\n--- Client reply ---\n${replyText}`
    project.questions[0]!.reason = "From the client's latest reply: The client was not sure about this."

    renderProject(project, (p) => <ClientReply project={p} />)
    expect(screen.getByText('Client · Reply #1')).toBeInTheDocument()
    expect(screen.getByText('From their reply')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copy message to send/i })).toBeInTheDocument()
  })

  it('shows all-clear state and brief CTA when no questions remain', () => {
    const project = bakeryProject()
    project.request_text = `${project.request_text}\n\n--- Client reply ---\nCash on pickup only.`
    project.questions = []
    project.conflicts = []

    renderProject(project, (p) => <ClientReply project={p} />)
    expect(screen.getByText('All clear!')).toBeInTheDocument()
    expect(screen.getByText('Client · Reply #1')).toBeInTheDocument()
    expect(screen.getByText('Cash on pickup only.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open Project Brief/i })).toBeInTheDocument()
  })
})
