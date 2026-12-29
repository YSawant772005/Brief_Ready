import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { bakeryProject } from '../../api/mock/bakery'
import { renderProject } from '../../test/render'
import { Brief } from './BriefPage'

describe('brief', () => {
  it('never shows an unsettled item without "To be confirmed"', () => {
    const project = bakeryProject()
    project.unclear[1]!.user_text = 'A modern look'
    renderProject(project, (p) => <Brief project={p} />)
    const brief = screen.getByRole('region', { name: 'Project brief' })

    for (const item of [...project.unclear, ...project.missing]) {
      const text = item.user_text ?? item.statement
      const lines = within(brief).queryAllByText(text, { exact: false })
      const expected = !('importance' in item) || item.importance >= 3
      expect(lines.length > 0, text).toBe(expected)
      for (const line of lines) {
        expect(line.closest('li')).toHaveTextContent('To be confirmed')
      }
    }
  })

  it('leaves out dismissed items and keeps exclusions out of the checklist', () => {
    const project = bakeryProject()
    project.unclear[3]!.dismissed = true
    project.confirmed[2]!.is_exclusion = true
    renderProject(project, (p) => <Brief project={p} />)
    expect(screen.queryByText('A blog may be wanted.')).not.toBeInTheDocument()
    const checklist = screen.getByRole('region', { name: 'Checklist' })
    expect(within(checklist).queryByText('Customers can order cakes online.')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Not included' })).toBeInTheDocument()
  })
})
