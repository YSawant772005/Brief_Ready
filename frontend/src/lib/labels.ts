import type { Category, ProjectType } from '../api/types'

// Order and names match SECTION_TITLES in backend/app/services/brief.py.
export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'goal', label: 'Objectives' },
  { id: 'deliverable', label: 'Deliverables' },
  { id: 'feature', label: 'Functional scope' },
  { id: 'quality', label: 'Non-functional requirements' },
  { id: 'design', label: 'Design' },
  { id: 'content', label: 'Content' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'budget', label: 'Budget' },
  { id: 'constraint', label: 'Constraints' },
  { id: 'responsibility', label: 'Responsibilities and dependencies' },
  { id: 'audience', label: 'Audience' },
  { id: 'acceptance', label: 'Acceptance criteria' },
]

// Shown even when empty ("To be confirmed"), as the brief requires.
export const ALWAYS_SHOWN: Category[] = [
  'goal',
  'deliverable',
  'feature',
  'timeline',
  'budget',
  'acceptance',
]

export const CHECKLIST_CATEGORIES: Category[] = [
  'deliverable',
  'feature',
  'quality',
  'design',
]

export const PROJECT_TYPES: { id: ProjectType; label: string; phrase: string }[] = [
  { id: 'project', label: 'General project', phrase: 'a general project' },
  { id: 'website', label: 'Website', phrase: 'a website' },
  { id: 'ecommerce', label: 'Online shop', phrase: 'an online shop' },
  { id: 'web_app', label: 'Web app', phrase: 'a web app' },
  { id: 'mobile_app', label: 'Mobile app', phrase: 'a mobile app' },
  { id: 'design_only', label: 'Design only', phrase: 'design work only' },
]

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000))
}
