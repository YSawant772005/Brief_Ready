import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { setTransport } from '../../api/client'
import { bakeryProject } from '../../api/mock/bakery'
import type { FinalDocumentView, MarketEstimateView } from '../../api/types'
import { renderProject } from '../../test/render'
import { FinalDocumentStudio } from '../brief/FinalDocumentStudio'
import { MarketEstimateStudio } from './EstimatePage'

const MOCK_ESTIMATE: MarketEstimateView = {
  project_id: 'bakery',
  project_type_label: 'Online shop',
  region: 'india',
  region_label: 'India',
  currency: 'INR',
  currency_symbol: '₹',
  tier: 'mid',
  tier_label: 'Mid-Level Freelancer',
  hourly_rate: 1400,
  floor_price: 56000,
  recommended_price: 72000,
  ceiling_price: 89500,
  total_hours_min: 40,
  total_hours_max: 64,
  estimated_weeks_min: 1.6,
  estimated_weeks_max: 3.2,
  confidence_score: 52,
  uncertainty_pct: 28,
  rush_detected: true,
  rush_applied: true,
  rush_reason: 'Client message mentions "ASAP" — tight turnaround commands +25%.',
  line_items: [
    {
      id: 'base_scope',
      label: 'Core Online shop Foundation',
      category: 'Base Scope',
      source: 'base',
      hours_min: 30,
      hours_max: 48,
      amount_min: 42000,
      amount_max: 67000,
      note: 'Storefront architecture and checkout QA',
    },
    {
      id: 'online_payments',
      label: 'Online Payments & Checkout Integration',
      category: 'Payments',
      source: 'feature_driver',
      hours_min: 10,
      hours_max: 16,
      amount_min: 14000,
      amount_max: 22500,
      note: 'Card/UPI integration and receipts',
    },
  ],
  unpriced_risks: ['Conflict: Card vs no online payments'],
  budget_comparison: {
    client_budget_raw: '₹40,000',
    client_budget_amount: 40000,
    currency: 'INR',
    currency_symbol: '₹',
    status: 'tight',
    verdict: 'Tight budget — market floor is ₹56,000.',
    suggested_reply: 'Thanks for sharing your ₹40,000 budget — we can start with Phase 1!',
  },
  rag_precedents: [],
}

const MOCK_DOC: FinalDocumentView = {
  project_id: 'bakery',
  document_id: 'BR-2026-BAKERY',
  generated_at: '2026-12-31T12:00:00Z',
  title: 'Modern Crumb Bakery',
  project_type_label: 'Online shop',
  readiness_pct: 45,
  confirmed_count: 5,
  open_count: 6,
  freelancer_name: 'Sohan',
  studio_name: 'PixelCraft',
  contact_email: 'sohan@pixelcraft.dev',
  client_name: 'Modern Crumb',
  payment_terms: '40% upfront, 30% midpoint review, 30% on launch',
  quote_validity_days: 14,
  include_pricing: true,
  include_quotes: true,
  include_open_items: true,
  include_signoff: true,
  quoted_price: 72000,
  executive_summary: 'Online cake ordering website for Modern Crumb.',
  sections: [
    {
      id: 'functional_scope',
      title: '2. Confirmed Deliverables & Functional Requirements',
      items: [
        {
          id: 'c1',
          text: 'Customers should be able to order cakes online.',
          provenance_label: null,
          quotes: ['Customers should be able to order cakes online'],
          confirmation_note: null,
          done: false,
        },
      ],
    },
  ],
  exclusions: [],
  timeline_and_responsibilities: [],
  acceptance_criteria: [],
  open_items: [
    {
      id: 'u1',
      kind: 'conflict',
      statement: 'Card online vs no online payments',
      reason: 'Contradictory payment instructions',
    },
  ],
  questions: ['Card online or cash on pickup?'],
  estimate: MOCK_ESTIMATE,
  markdown: '# Final Requirements Document',
  html: '<!doctype html><html><body>OK</body></html>',
  filename_base: 'modern-crumb-requirements',
}

describe('Market Value & Final Document Studio', () => {
  it('renders recommended market value, budget reality check, and line items', async () => {
    setTransport(async (url) => {
      if (url.endsWith('/estimate')) {
        return new Response(JSON.stringify(MOCK_ESTIMATE), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    })

    renderProject(bakeryProject(), (p) => <MarketEstimateStudio project={p} />)

    expect(await screen.findByText('Core Online shop Foundation')).toBeInTheDocument()
    expect(screen.getAllByText('₹72,000').length).toBeGreaterThan(0)
    expect(screen.getByText(/Client Budget Reality Check/i)).toBeInTheDocument()
    expect(screen.getByText(/Conflict: Card vs no online payments/)).toBeInTheDocument()
  })

  it('renders Final Requirements Document Studio and toggles pricing', async () => {
    let lastBody: Record<string, unknown> | null = null
    setTransport(async (url, init) => {
      if (url.endsWith('/workspace/profile')) {
        return new Response(
          JSON.stringify({
            freelancer_name: 'Sohan',
            studio_name: 'PixelCraft',
            contact_email: 'sohan@pixelcraft.dev',
            default_region: 'india',
            default_tier: 'mid',
            custom_hourly_rate: null,
            payment_terms: '40% upfront, 30% midpoint review, 30% on launch',
            quote_validity_days: 14,
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/document')) {
        lastBody = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : null
        return new Response(
          JSON.stringify({
            ...MOCK_DOC,
            include_pricing: Boolean(lastBody?.include_pricing),
            estimate: lastBody?.include_pricing ? MOCK_ESTIMATE : null,
          }),
          { status: 200 },
        )
      }
      return new Response('{}', { status: 200 })
    })

    renderProject(bakeryProject(), (p) => <FinalDocumentStudio project={p} />)

    expect(await screen.findByText('Online cake ordering website for Modern Crumb.')).toBeInTheDocument()
    expect(screen.queryByText('7. Commercial Quote & Payment Schedule')).not.toBeInTheDocument()

    await userEvent.click(screen.getByLabelText('Include Market Quote & Terms'))
    expect(await screen.findByText('7. Commercial Quote & Payment Schedule')).toBeInTheDocument()
    expect(screen.getByText('₹72,000')).toBeInTheDocument()
  })
})
