# Wireframes

These show layout and priority, not final appearance. Behaviour is described in [UI and UX design](UI_UX_DESIGN.md). The Review screen also has a [visual reference](design-reference/workspace.html).

All examples use the [bakery demo message](TESTING_STRATEGY.md#the-demo-message). They show **expected** output, since nothing has been built.

## 1. Home

```text
┌──────────────────────────────────────────────────────────────────────┐
│ BriefReady                                   Projects   New request  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   See what your client actually said.                                │
│   Paste a project request. BriefReady separates what's confirmed     │
│   from what's vague or missing, and gives you the questions to send. │
│                                                                      │
│   ┌──────────────────────────────────────────────────────────────┐   │
│   │ Paste the client's email or chat here                        │   │
│   │                                                              │   │
│   │                                                              │   │
│   └──────────────────────────────────────────────────────────────┘   │
│   Date received (optional) [ 29 Dec 2026 ]          [ Analyse ]      │
│                                                                      │
│   Try a sample:  One-line request   Bakery chat   Clinic booking     │
│                                                                      │
│   Your text is sent to a hosted Qwen model and deleted from          │
│   BriefReady after 30 days. Remove passwords and personal details.   │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Progress

```text
┌───────────────────────────────┬──────────────────────────────────────┐
│ The request                   │ Analysing                            │
│                               │                                      │
│ Hi, I need a website for my   │  ✓ Reading the request               │
│ bakery, Modern Crumb. It      │  ● Checking every quote              │
│ should look modern and…       │  ○ Looking for missing decisions     │
│                               │  ○ Preparing your review             │
└───────────────────────────────┴──────────────────────────────────────┘
```

## 3. Review, wide screen

```text
┌──────────────────────────────────────────────────────────────────────┐
│ BriefReady                                   Projects   New request  │
├──────────────────────────────────────────────────────────────────────┤
│ Modern Crumb website            [Review]  Questions   Brief          │
│ 5 confirmed · 5 unclear · 19 missing    4 key decisions still open   │
│ Treated as an online shop. Change                                    │
├───────────────────────────────┬──────────────────────────────────────┤
│ The request                   │ NEEDS AN ANSWER                      │
│                               │                                      │
│ Hi, I need a website for my   │ ⇄ Conflict: Online payment           │
│ ───────────────────────────   │   "pay by card on the site"          │
│ bakery, Modern Crumb. It      │   "no online payments for now"       │
│ ────────────────────          │   [Settle this]                      │
│ should look modern and have   │ ──────────────────────────────────── │
│        - - - - - -            │ ? The website should look modern.    │
│ 5 pages. Customers should be  │   "should look modern"               │
│ able to order cakes online    │   Vague term                         │
│ ──────────────────────────    │   Edit   Mark as confirmed   Dismiss │
│ and pay by card on the site.  │ ──────────────────────────────────── │
│     ═══════════════════════   │ ? A blog may be wanted.              │
│ Maybe a blog later.           │   "Maybe a blog later" · Tentative   │
│ - - - - - - - - - -           │                                      │
│ …                             │ CONFIRMED                            │
│                               │ ✓ The website needs 3 pages.         │
│                               │   "Actually 3 pages is enough"       │
│                               │   Replaces: "5 pages"                │
│                               │                                      │
│                               │ MISSING                              │
│                               │ ○ Purpose                            │
│                               │ ○ Who writes the text                │
│                               │ Show 13 smaller decisions            │
│                               │                                      │
│                               │ + Add something the client told you   │
└───────────────────────────────┴──────────────────────────────────────┘
```

`───` is Confirmed, `- -` is Unclear and `═══` is a conflict.

## 4. Settle a conflict

```text
┌──────────────────────────────────────────────────────┐
│ Which is right?                                      │
│                                                      │
│ ( ) "pay by card on the site"                        │
│ ( ) "no online payments for now"                     │
│ ( ) Something else  [_____________________________]  │
│                                                      │
│ How do you know?    [ Client email, 4 Jan          ] │
│                                                      │
│ This will be labelled "Confirmed by you".            │
│                                 [Cancel]  [Save]     │
└──────────────────────────────────────────────────────┘
```

## 5. Mark as confirmed

```text
┌──────────────────────────────────────────────────────┐
│ What did the client decide?                          │
│ The client wrote: "We need it ASAP"                  │
│                                                      │
│ Answer              [ Launch by 1 March 2027       ] │
│ How do you know?    [ Phone call, 3 Jan            ] │
│                                                      │
│                       [Cancel]  [Mark as confirmed]  │
└──────────────────────────────────────────────────────┘
```

## 6. Questions

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Modern Crumb website             Review  [Questions]  Brief          │
├──────────────────────────────────────┬───────────────────────────────┤
│ ASK FIRST        How is this ranked? │ Message to client             │
│                                      │                               │
│ ☑ 1. You mentioned both "pay by card │ Hi,                           │
│      on the site" and "no online     │                               │
│      payments for now". Which is     │ Thanks for the details. A few │
│      right?                          │ questions before I start:     │
│      The two lines disagree          │                               │
│      Online shop → Payment methods   │ 1. You mentioned both…        │
│ ──────────────────────────────────── │ 2. What is the main thing…    │
│ ☑ 2. What is the main thing this     │ 3. Roughly how many products… │
│      should achieve for you?         │ 4. You mentioned "cash on…    │
│      2 other decisions wait on this  │ 5. You mentioned "ASAP"…      │
│ ──────────────────────────────────── │                               │
│ ☑ 3. Roughly how many products…      │ Thanks!                       │
│ ☑ 4. You mentioned "cash on pickup"… │                               │
│ ☑ 5. You mentioned "ASAP"…           │ [ Copy questions ]            │
│                                      │                               │
│ ASK LATER (19)                    ▾  │                               │
└──────────────────────────────────────┴───────────────────────────────┘
```

## 7. Brief and checklist

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Modern Crumb website             Review   Questions  [Brief]         │
├────────────────────────────────────────────┬─────────────────────────┤
│ Project brief                  [ Copy ▾ ]  │ Checklist     [ Copy ]  │
│                                            │                         │
│ Goal                                       │ ☐ Website for the       │
│   TO BE CONFIRMED  Main purpose            │   Modern Crumb bakery   │
│                                            │ ☐ 3 pages               │
│ Deliverables                               │ ☐ Customers can order   │
│   A website for the Modern Crumb bakery.   │   cakes online          │
│   3 pages.                                 │                         │
│                                            │ Waiting for the client  │
│ Features                                   │ · Online payment        │
│   Customers can order cakes online.        │ · Deadline              │
│   TO BE CONFIRMED  Online payment          │ · Look and feel         │
│   TO BE CONFIRMED  Blog                    │ · and more              │
│                                            │                         │
│ Budget                                     │ Notes                   │
│   ₹40,000.                                 │ [                     ] │
│   + Add a line                             │                         │
└────────────────────────────────────────────┴─────────────────────────┘
```

## 8. Projects

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Projects                                          [ New request ]    │
├──────────────────────────────────────────────────────────────────────┤
│ Modern Crumb website        29 Dec    4 key decisions open    Delete │
│ Deleted in 30 days                                                   │
├──────────────────────────────────────────────────────────────────────┤
│ Delete everything                                                    │
│ Projects are linked to this browser. Clearing cookies loses access.  │
└──────────────────────────────────────────────────────────────────────┘
```

## 9. Review, phone

```text
┌────────────────────────────┐
│ BriefReady             ☰   │
│ Modern Crumb website       │
│ [Review] Questions  Brief  │
│ 5 confirmed · 5 unclear    │
│ 19 missing                 │
│ 4 key decisions still open │
│ [ Show the full request ]  │
├────────────────────────────┤
│ NEEDS AN ANSWER            │
│ ⇄ Conflict: Online payment │
│   "pay by card on the site"│
│   "no online payments for  │
│   now"                     │
│   [ Settle this ]          │
│ ────────────────────────── │
│ ? The website should look  │
│   modern.                  │
│   "should look modern"     │
│   Vague term         More  │
└────────────────────────────┘
```

## 10. Limited mode

```text
┌──────────────────────────────────────────────────────────────────────┐
│ ! The language model is unavailable, so this is a partial check.     │
│   Nothing has been confirmed.                       [ Try again ]    │
├──────────────────────────────────────────────────────────────────────┤
│ VAGUE WORDING FOUND                                                  │
│ ? "modern"    ? "ASAP"                                               │
│                                                                      │
│ NOT ANALYSED: CHECK WHETHER THE CLIENT COVERED THESE                 │
│ ○ Purpose   ○ Pages   ○ Deadline   ○ Who writes the text             │
└──────────────────────────────────────────────────────────────────────┘
```
