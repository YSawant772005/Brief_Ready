import type { Sample } from '../../api/types'

// Same three built-in samples as backend/app/services/samples.json (used if fetching fails).
export const FALLBACK_SAMPLES: Sample[] = [
  { id: 'one-line', label: 'One-line request', text: 'Build a modern website quickly.' },
  {
    id: 'bakery',
    label: 'Bakery chat',
    text: 'Hi, I need a website for my bakery, Modern Crumb. It should look modern and have 5 pages. Customers should be able to order cakes online and pay by card on the site. Maybe a blog later. My nephew will send the photos. Budget is ₹40,000. Actually 3 pages is enough to start. We need it ASAP. Also no online payments for now, cash on pickup is fine.',
  },
  {
    id: 'clinic',
    label: 'Clinic booking',
    text: 'Hello, I run a small physiotherapy clinic and want patients to be able to book appointments online. The site should feel calm and clean. It has to be live by 15 March 2027 because our second therapist starts then. If it does not cost much extra, could you also send appointment reminders by SMS? I will write the text about our treatments myself.',
  },
]
