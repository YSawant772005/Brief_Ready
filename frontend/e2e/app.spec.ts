import { expect, test } from '@playwright/test'

test('the first screen asks only for the client message', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'See what your client actually said.' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Try it live now' }).click()
  await expect(page).toHaveURL(/\/new$/)
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await expect(page.getByLabel('Client request')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Analyse request' })).toBeDisabled()
  await expect(page.getByText('Date received')).toHaveCount(0)
  await expect(page.getByText(/deleted from BriefReady after 30 days/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'One-line request' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Bakery chat' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clinic booking' })).toBeVisible()
})

test('a pasted request reaches the review, the brief and a Markdown download', async ({ page }) => {
  await page.goto('/new')
  await page.getByRole('button', { name: 'Bakery chat' }).click()
  await expect(page.getByLabel('Client request')).toHaveValue(/Modern Crumb/)
  await page.getByRole('button', { name: 'Analyse request' }).click()

  await expect(page).toHaveURL(/\/p\/[^/]+\/review$/)
  await expect(page.getByRole('heading', { name: 'Needs an answer' })).toBeVisible()
  await expect(page.getByText('Nothing has been confirmed.')).toBeVisible()
  await expect(page.getByText('No language model is set up')).toBeVisible()

  await page.getByRole('link', { name: 'brief', exact: true }).click()
  await expect(page).toHaveURL(/\/p\/[^/]+\/brief$/)
  const brief = page.getByRole('region', { name: 'Project brief' })
  await expect(brief.getByRole('heading', { name: 'Project overview' })).toBeVisible()
  await expect(brief.getByRole('heading', { name: 'Objectives' })).toBeVisible()
  await expect(brief.getByText('To be confirmed').first()).toBeVisible()
  await expect(brief.getByRole('heading', { name: 'Unresolved decisions' })).toBeVisible()
  await expect(brief.getByText(/To be confirmed:/).first()).toBeVisible()

  const checklist = page.getByRole('region', { name: 'Checklist' })
  await expect(checklist.getByRole('heading', { name: 'Checklist' })).toBeVisible()
  await expect(checklist.getByText('Waiting for the client')).toBeVisible()

  await page.getByRole('button', { name: 'Copy' }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Download Markdown' }).click()
  const download = await pending
  expect(download.suggestedFilename()).toMatch(/\.md$/)
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  const exported = Buffer.concat(chunks).toString('utf-8')
  expect(exported).toContain('# Project brief:')
  expect(exported).toContain('To be confirmed:')
})

test('the full flow works at 360px wide without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  const overflowHome = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(overflowHome).toBe(false)

  await page.goto('/new')
  await expect(page.getByRole('button', { name: 'Analyse request' })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)

  await page.getByRole('button', { name: 'One-line request' }).click()
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page).toHaveURL(/\/p\/[^/]+\/review$/)
  await expect(page.getByRole('heading', { name: 'Needs an answer' })).toBeVisible()
  await page.getByRole('link', { name: 'brief', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Project brief' })).toBeVisible()
  const overflowBrief = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(overflowBrief).toBe(false)
})
