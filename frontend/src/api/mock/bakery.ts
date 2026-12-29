import { FALLBACK_SAMPLES } from '../../features/home/samples'
import { codePointLength } from '../../lib/textRanges'
import type {
  Category,
  ConfirmedItem,
  Evidence,
  MissingItem,
  ProjectDetail,
  QuestionView,
  SpanRole,
  UnclearItem,
  UnclearReason,
} from '../types'

export const BAKERY_TEXT = FALLBACK_SAMPLES[1]!.text

function at(quote: string, role: SpanRole = 'support'): Evidence {
  const index = BAKERY_TEXT.indexOf(quote)
  if (index < 0) throw new Error(`Quote not in the demo message: ${quote}`)
  const start = codePointLength(BAKERY_TEXT.slice(0, index))
  return { start, end: start + codePointLength(quote), quote, role }
}

function confirmed(
  id: string,
  category: Category,
  statement: string,
  evidence: Evidence[],
  extra: Partial<ConfirmedItem> = {},
): ConfirmedItem {
  return {
    id,
    category,
    statement,
    evidence,
    user_text: null,
    dismissed: false,
    version: 1,
    provenance: 'client_request',
    replaces_text: null,
    date_hint: null,
    confirmation_note: null,
    is_exclusion: false,
    can_reopen: false,
    done: false,
    ...extra,
  }
}

function unclear(
  id: string,
  category: Category,
  statement: string,
  reason_code: UnclearReason,
  reason_text: string,
  evidence: Evidence[],
  conflict_id: string | null = null,
): UnclearItem {
  return {
    id,
    category,
    statement,
    reason_code,
    reason_text,
    evidence,
    conflict_id,
    user_text: null,
    dismissed: false,
    version: 1,
    date_hint: null,
  }
}

function missing(
  id: string,
  category: Category,
  statement: string,
  importance: number,
  why: string,
): MissingItem {
  return {
    id,
    category,
    statement,
    importance,
    why,
    graph_path: ['Online shop', statement],
    user_text: null,
    dismissed: false,
    version: 1,
  }
}

function question(
  rank: number,
  item_id: string,
  text: string,
  reason: string,
  path: string,
  importance: number,
  waiting: number,
  bonus: number,
): QuestionView {
  return {
    id: `q${rank}`,
    item_id,
    rank,
    bucket: rank <= 5 ? 'ask_first' : 'ask_later',
    text,
    user_text: null,
    reason,
    graph_path: ['Online shop', path],
    score: 3 * importance + 2 * Math.min(waiting, 4) + bonus,
    score_parts: { importance, waiting, bonus },
    included: rank <= 5,
  }
}

export function bakeryProject(): ProjectDetail {
  const card = at('pay by card on the site', 'conflict_a')
  const noPay = at('no online payments for now', 'conflict_b')
  const now = Date.now()
  const project: ProjectDetail = {
    id: 'demo',
    title: 'Modern Crumb website',
    request_text: BAKERY_TEXT,
    received_on: null,
    notes: '',
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + 30 * 86_400_000).toISOString(),
    project_type: { id: 'ecommerce', label: 'Online store', source: 'detected' },
    run: {
      state: 'done',
      stage_label: 'Review ready',
      notices: [],
      limited_reason: null,
      error: null,
      can_retry: false,
    },
    summary: { confirmed: 0, unclear: 0, missing: 0, key_decisions_open: 0, blocked: 0 },
    confirmed: [
      confirmed('c1', 'deliverable', 'A website for the Modern Crumb bakery.', [
        at('I need a website for my bakery, Modern Crumb'),
      ]),
      confirmed(
        'c2',
        'deliverable',
        'The website needs 3 pages to start.',
        [at('Actually 3 pages is enough to start'), at('5 pages', 'replaced')],
        { replaces_text: '5 pages' },
      ),
      confirmed('c3', 'feature', 'Customers can order cakes online.', [
        at('Customers should be able to order cakes online'),
      ]),
      confirmed('c4', 'responsibility', "The client's nephew will send the photos.", [
        at('My nephew will send the photos'),
      ]),
      confirmed('c5', 'budget', 'The budget is ₹40,000.', [at('Budget is ₹40,000')]),
    ],
    unclear: [
      unclear(
        'u1',
        'feature',
        'Can customers pay online?',
        'conflicting',
        'Two lines disagree.',
        [card, noPay],
        'k1',
      ),
      unclear(
        'u2',
        'design',
        'The website should look modern.',
        'vague_term',
        '"modern" can mean different things to different people.',
        [at('should look modern')],
      ),
      unclear(
        'u3',
        'timeline',
        'The work is needed as soon as possible.',
        'vague_term',
        '"ASAP" is not a date.',
        [at('We need it ASAP')],
      ),
      unclear('u4', 'feature', 'A blog may be wanted.', 'tentative', 'Tentative wording.', [
        at('Maybe a blog later'),
      ]),
      unclear(
        'u5',
        'feature',
        'Delivery or collection',
        'mentioned_not_resolved',
        'Pickup is mentioned, but delivery is not settled.',
        [at('cash on pickup is fine', 'mention')],
      ),
    ],
    missing: [
      missing('m1', 'goal', 'Main purpose', 5, "The message doesn't say what the site should achieve."),
      missing('m2', 'feature', 'Product catalogue', 5, 'Asked because customers will order online.'),
      missing('m3', 'acceptance', 'Definition of done', 4, "The message doesn't say how it will be judged finished."),
      missing('m4', 'content', 'Who writes the text', 4, 'Only photos are covered.'),
      missing('m5', 'content', 'Logo and brand material', 3, "The message doesn't mention a logo."),
      missing('m6', 'constraint', 'Domain and hosting', 3, "The message doesn't mention either."),
      missing('m7', 'audience', 'Who will use it', 2, "The message doesn't describe customers."),
    ],
    conflicts: [
      {
        id: 'k1',
        item_id: 'u1',
        kind: 'yes_no',
        nature: 'contradiction',
        explanation: 'These two lines disagree, and nothing shows that one replaces the other.',
        side_a: { statement: 'Customers pay by card on the site.', evidence: [card] },
        side_b: { statement: 'No online payments for now.', evidence: [noPay] },
      },
    ],
    questions: [
      question(
        1,
        'u1',
        'You mentioned both "pay by card on the site" and "no online payments for now". Which is right?',
        'The two lines disagree.',
        'Payment methods',
        5,
        2,
        4,
      ),
      question(2, 'm1', 'What is the main thing this should achieve for you?', 'Other decisions wait on this.', 'Purpose', 5, 2, 0),
      question(3, 'm2', 'Roughly how many products will you sell?', 'Other decisions wait on this.', 'Product catalogue', 4, 3, 0),
      question(4, 'u5', 'You mentioned "cash on pickup". Do you also deliver?', 'Pickup is mentioned, but delivery is not.', 'Delivery options', 4, 2, 2),
      question(5, 'u3', 'You mentioned "ASAP". What date do you need it by?', '"ASAP" is not a date.', 'Deadline', 5, 0, 2),
      question(6, 'u2', 'You mentioned "modern". Can you share a site you like?', '"modern" is vague.', 'Look and feel', 3, 0, 2),
      question(7, 'm4', 'Who will write the text for the pages?', 'The price depends on it.', 'Who writes the text', 3, 0, 0),
    ],
    blocked_claims: [
      {
        statement: 'The website must have customer accounts.',
        claimed_quote: 'customers will log in',
        reason_code: 'quote_not_found',
        reason_text: 'These words are not in the message.',
      },
    ],
  }
  return recount(project)
}

export function recount(project: ProjectDetail): ProjectDetail {
  const live = <T extends { dismissed: boolean }>(items: T[]) => items.filter((i) => !i.dismissed)
  project.summary = {
    confirmed: live(project.confirmed).length,
    unclear: live(project.unclear).length,
    missing: live(project.missing).length,
    key_decisions_open: live(project.missing).filter((i) => i.importance === 5).length,
    blocked: project.blocked_claims.length,
  }
  return project
}
