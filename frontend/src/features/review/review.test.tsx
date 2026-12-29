import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { setTransport } from '../../api/client'
import { bakeryProject } from '../../api/mock/bakery'
import type { ProjectDetail } from '../../api/types'
import { renderProject } from '../../test/render'
import { marksFor } from './marks'
import { Review } from './ReviewPage'

const row = (id: string) => document.querySelector<HTMLElement>(`[data-row="${id}"]`)!

let sent: { url: string; body: unknown }[] = []
function respondWith(status: number, body: unknown) {
  setTransport(async (url, init) => {
    sent.push({ url, body: init.body ? JSON.parse(init.body as string) : null })
    return new Response(JSON.stringify(body), { status })
  })
}

const show = (project: ProjectDetail) => renderProject(project, (p) => <Review project={p} />)
const openRequest = () =>
  userEvent.click(screen.getByRole('button', { name: 'Show the full request' }))

beforeEach(() => {
  sent = []
})

describe('review selection', () => {
  it('links a quote to its mark and a mark back to its item', async () => {
    show(bakeryProject())
    await userEvent.click(within(row('u2')).getByRole('button', { name: '“should look modern”' }))
    const mark = screen.getByRole('button', { name: 'Unclear: should look modern' })
    expect(mark).toHaveAttribute('data-selected', 'true')

    const budget = screen.getByRole('button', { name: 'Confirmed: Budget is ₹40,000' })
    budget.focus()
    await userEvent.keyboard('{Enter}')
    expect(row('c5')).toHaveAttribute('data-selected', 'true')
    expect(row('u2')).toHaveAttribute('data-selected', 'false')
  })

  it('works with the space key', async () => {
    show(bakeryProject())
    await openRequest()
    screen.getByRole('button', { name: 'Conflict: pay by card on the site' }).focus()
    await userEvent.keyboard(' ')
    expect(row('u1')).toHaveAttribute('data-selected', 'true')
  })

  it('never underlines replaced or user-settled wording as confirmed', () => {
    const project = bakeryProject()
    const solid = marksFor(project).filter((m) => m.style === 'confirmed')
    expect(solid).toHaveLength(5)
    project.confirmed[0]!.provenance = 'user_confirmed'
    expect(marksFor(project).filter((m) => m.style === 'confirmed')).toHaveLength(4)
  })
})

describe('mark as confirmed', () => {
  it('needs an answer only, and treats the note as optional', async () => {
    const project = bakeryProject()
    respondWith(200, project)
    show(project)
    await userEvent.click(within(row('u3')).getByRole('button', { name: 'Mark as confirmed' }))
    const dialog = screen.getByRole('dialog', { name: 'What did the client decide?' })
    const submit = within(dialog).getByRole('button', { name: 'Mark as confirmed' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Answer'), 'Launch by 1 March')
    expect(submit).toBeEnabled()
    await userEvent.click(submit)
    expect(sent[0]).toEqual({
      url: '/api/v1/items/u3/confirm',
      body: { version: 1, answer: 'Launch by 1 March', note: null },
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sends the optional note when the user fills it in', async () => {
    const project = bakeryProject()
    respondWith(200, project)
    show(project)
    await userEvent.click(within(row('u3')).getByRole('button', { name: 'Mark as confirmed' }))
    const dialog = screen.getByRole('dialog', { name: 'What did the client decide?' })
    await userEvent.type(within(dialog).getByLabelText('Answer'), 'Launch by 1 March')
    await userEvent.type(
      within(dialog).getByLabelText('How do you know? (optional)'),
      'Phone call',
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as confirmed' }))
    expect(sent[0]).toEqual({
      url: '/api/v1/items/u3/confirm',
      body: { version: 1, answer: 'Launch by 1 March', note: 'Phone call' },
    })
  })

  it('keeps the typed text when the item changed elsewhere', async () => {
    respondWith(409, {
      error: { code: 'VERSION_CONFLICT', message: 'Changed', field: null, request_id: 'r' },
    })
    show(bakeryProject())
    await userEvent.click(within(row('u3')).getByRole('button', { name: 'Mark as confirmed' }))
    await userEvent.type(screen.getByLabelText('Answer'), 'March')
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as confirmed' }),
    )
    expect(await screen.findByText('This was changed elsewhere.')).toBeInTheDocument()
    expect(screen.getByLabelText('Answer')).toHaveValue('March')
  })
})

describe('settle a conflict', () => {
  it('requires a choice and an answer for something else, but no note', async () => {
    const project = bakeryProject()
    respondWith(200, project)
    show(project)
    await userEvent.click(screen.getByRole('button', { name: 'Settle this' }))
    const dialog = screen.getByRole('dialog', { name: 'Which is right?' })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Something else' }))
    expect(save).toBeDisabled()
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Something else' }),
      'Cash on collection',
    )
    await userEvent.click(save)
    expect(sent[0]).toEqual({
      url: '/api/v1/conflicts/k1/resolve',
      body: { choice: 'other', answer: 'Cash on collection', note: null },
    })
  })

  it('names a possible contradiction and asks which matters more', async () => {
    const project = bakeryProject()
    project.conflicts[0]!.nature = 'possible_contradiction'
    show(project)
    expect(screen.getByText('Possible contradiction')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Settle this' }))
    expect(screen.getByRole('dialog', { name: 'Which matters more?' })).toBeInTheDocument()
  })

  it('names a schedule risk and asks for the timing to put in the brief', async () => {
    const project = bakeryProject()
    project.conflicts[0]!.nature = 'schedule_risk'
    show(project)
    expect(screen.getByText('Schedule risk')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Settle this' }))
    const dialog = screen.getByRole('dialog', { name: 'How should the timing work?' })
    expect(within(dialog).getByLabelText('What timing should be in the brief?')).toBeInTheDocument()
  })
})
