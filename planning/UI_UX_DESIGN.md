# UI and UX Design

## Design idea: the marked-up letter

BriefReady should feel like a careful colleague going through a printed message with a pen. Firm facts are underlined, vague words are marked, and gaps are written in the margin.

This avoids the usual AI-dashboard look: no gradients, glowing panels, chat bubbles, robot icons or large score dials.

**One rule carries the identity: the client's words are always set in a serif typeface, and BriefReady's words are always set in a sans-serif.** Users learn who is speaking without being told.

A static reference is in [`design-reference/workspace.html`](design-reference/workspace.html). It uses sample data and is not application code.

## Visual identity

### Colour

Status colours follow the Round 1 deck, made dark enough for text.

| Token | Value | Use | Contrast |
|---|---|---|---:|
| `ink` | `#14213D` | Main text | 15.0 on canvas |
| `muted` | `#55637A` | Secondary text | 5.7 on canvas |
| `canvas` | `#F6F8FA` | Page background | |
| `surface` | `#FFFFFF` | Panels | |
| `line` | `#D5DCE5` | Dividers. Never the only sign of a control. | |
| `primary` | `#1E3A8A` | Main actions, links, focus | 10.4 with white |
| `confirmed` | `#0B6E4F` on `#E7F4EE` | Confirmed | 5.5 |
| `unclear` | `#8A5300` on `#FDF3DC` | Unclear | 5.7 |
| `missing` | `#A3213F` on `#FCECEF` | Missing | 6.5 |
| `conflict` | `#6B2FA0` on `#F3ECFA` | Conflict | 7.2 |

Ratios were calculated with the WCAG formula. All pass AA for normal text. Dark mode is not planned for Round 2.

### Status never depends on colour alone

| Status | Mark in the text | Label |
|---|---|---|
| Confirmed | Solid underline | "Confirmed" with a tick |
| Unclear | Dashed underline | "Unclear" with a question mark |
| Conflict | Double underline | "Conflict" with two opposing arrows |
| Missing | Nothing to mark, because it is absent | "Missing" with an empty circle |

### Type

| Role | Typeface | Size |
|---|---|---|
| Client's words | Source Serif 4 | 17px, line height 1.65 |
| Interface | Public Sans | 15px, line height 1.5 |
| Page title | Public Sans, semibold | 24px |
| Section title | Public Sans, semibold | 17px |
| Small labels | Public Sans, medium | 13px |

Both are open typefaces. Host the files with the app, so no request goes to a font service, and confirm licences when adding them. Nothing goes below 13px.

### Space and shape

Spacing follows 4, 8, 12, 16, 24, 32 and 48. Corners are 6px on controls and 8px on panels. Use lines to separate items in a list, and keep shadows for things that float, such as menus and dialogs. Do not put every item in its own card.

## Components

Built from Radix primitives with our own styling: button, text field, tabs, dialog, menu, tooltip, notice, status label, quote, item row, conflict panel, question row, progress list, empty state.

Buttons come in three kinds: primary (one per screen), secondary, and plain text. Icons come from one open set and always have a text label or accessible name.

## Navigation

A slim top bar holds the name, **Projects** and **New request**. Inside a project, three tabs follow the work:

**Review → Questions → Brief**

There is no sidebar. Three destinations do not need one.

## The twelve suggested screens

Twelve separate screens would scatter one job. Seeing status *beside* the original text is the whole point, so they become five.

| Suggested | Decision | Why |
|---|---|---|
| 1. Landing page | **Home** | The paste box is the landing page |
| 2. Dashboard | **Projects** list | No charts, because there is nothing worth charting |
| 3. New project request | **Home** | Same action |
| 4. Analysis workspace | **Review** | The central screen |
| 5. Confirmed | Section in Review | Needs the original text beside it |
| 6. Unclear | Section in Review | Same |
| 7. Missing decisions | Section in Review | Same |
| 8. Knowledge graph | Short path on each question | Answers "why this?" without a diagram |
| 9. Clarification questions | **Questions** | A separate task with its own output |
| 10. Editable brief | **Brief** | A separate output |
| 11. Deliverables checklist | Section in Brief | Read and copied together |
| 12. Export and final review | Copy buttons on each screen | Copying should not need another page |

## Screens

[Wireframes](WIREFRAMES.md) show the layouts.

### 1. Home (`/`)

| | |
|---|---|
| **Purpose** | Paste a request within seconds of arriving |
| **Order of attention** | What it does, paste box, samples, privacy note |
| **Components** | One-line promise, large text field, optional "date received", button, three samples, small before-and-after example |
| **Actions** | Paste, choose a sample, analyse |
| **Behaviour** | The counter appears from 10,000 characters. A sample fills the box but does not submit. Typed text survives a refresh until submitted. |
| **Phone** | One column, with the button kept in reach |

Headline: **"See what your client actually said."**
Line beneath: "Paste a project request. BriefReady separates what's confirmed from what's vague or missing, and gives you the questions to send back."

### 2. Progress (inside `/p/:id/review`)

Shows the client's text at once, with the four real stages beside it. No false percentage. After 30 seconds: "This is taking longer than usual. You can leave this page and come back."

### 3. Review (`/p/:id/review`)

| | |
|---|---|
| **Purpose** | Decide what can be trusted |
| **Layout** | Client text on the left (about 42%), findings on the right. Each scrolls separately. |
| **Order of attention** | Counts and key open decisions, conflicts, Unclear, Confirmed, Missing |
| **Components** | Summary line, project type control, item rows, conflict panel, blocked panel |
| **Actions** | Find a quote, edit, confirm, dismiss, settle a conflict, change type, add an item |
| **Behaviour** | Selecting an item scrolls to its quote and strengthens the mark. Selecting marked text does the reverse. |
| **Phone** | Findings first, with each quote inline and a button that opens the full request |

Sections:

- **Conflicts and Unclear first**, because they need action. Confirmed follows as the record, and Missing comes last.
- **Missing starts short.** Show importance 4 and 5, then "Show 13 smaller decisions".
- **Project type** reads "Treated as an online shop. Change". The wording makes clear that it is our reading.
- **Blocked by evidence checks** is closed by default, with its count visible. It is hidden when empty.

### 4. Questions (`/p/:id/questions`)

| | |
|---|---|
| **Purpose** | Send a short, well-chosen list |
| **Order of attention** | Ask first (five), copy button, Ask later |
| **Components** | Question row with tick box, editable text, reason and path. Message preview. |
| **Actions** | Include or leave out, edit, copy |
| **Behaviour** | The preview updates at once. "How is this ranked?" opens the plain formula and the scores. |
| **Phone** | Preview below the list, with copy kept in reach |

### 5. Brief (`/p/:id/brief`)

| | |
|---|---|
| **Purpose** | Leave with something usable |
| **Order of attention** | Brief, checklist, notes |
| **Components** | Sections with editable lines, "To be confirmed" labels, checklist, notes, copy menu |
| **Actions** | Edit, add a line, tick, copy or download |
| **Behaviour** | Each line can show its source. Edited lines read "Edited by you", with "Restore original". |
| **Phone** | One column, with the checklist after the brief |

### 6. Projects (`/projects`)

A plain list: title, date, counts and days until deletion. Actions are open and delete. "Delete everything" sits at the bottom.

## States

| Situation | What the user sees |
|---|---|
| No projects | "No projects yet. Paste a client message to start." and a button |
| Nothing confirmed | "Nothing in this message is firm enough to confirm. Start with the questions." |
| Nothing unclear | "No vague wording found." |
| Limited mode | "The language model is unavailable, so this is a partial check. Nothing has been confirmed." and **Try again** |
| Failed | "We couldn't analyse this request. Your text is saved." and **Try again** |
| Offline while saving | "Not saved. We'll keep trying." The text stays in the field. |
| Changed in another tab | "This was changed elsewhere." with both versions |
| Limit reached | "You've reached 10 analyses this hour. Try again at 15:40." |
| Expired or unknown | "This project doesn't exist or has been deleted." |

## Wording

- Speak plainly and name the thing: "Copy questions", then "Questions copied".
- Never say "AI-powered", "smart" or "magic" inside the app.
- Never call something confirmed unless its status is Confirmed.
- Use "the client said" only with a quote.
- Avoid blame: "This message doesn't mention a deadline", not "You forgot a deadline".

## Accessibility

Target: WCAG 2.2 level AA.

| Area | Requirement |
|---|---|
| Keyboard | Everything works without a mouse, in a sensible order, with a visible 2px focus ring |
| Highlights | Marks that select an item act as buttons, named like "Unclear: modern". Use an inline `span` with `role="button"`, `tabindex="0"` and Enter and Space handling, because a real `button` cannot wrap across lines. |
| Progress | Stage changes are announced politely |
| Copy and save | Results are announced |
| Dialogs | Focus is held inside, then returned |
| Touch | Targets of at least 44px on phones |
| Zoom | Works at 200% and at 320px wide |
| Motion | Short and functional, and off when the user prefers reduced motion |

Check with axe in the browser tests **and** one manual pass with a keyboard and a screen reader. Automated tools find only some problems.

## Layout widths

| Width | Review layout |
|---|---|
| Under 768px | One column, with quotes inline |
| 768 to 1099px | One column, with the client text in a collapsible panel above |
| 1100px and over | Two panes |
