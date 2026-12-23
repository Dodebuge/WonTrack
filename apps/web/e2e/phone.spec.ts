import { card, column, expect, panel, test } from './fixtures.ts'

test('휴대폰에서 버튼으로 옮기고, 이슈는 전체 화면으로 연다', async ({ page, api, project }) => {
  await api.newIssue(project, '하나')
  await page.goto(`/p/${project.key}/board`)
  await card(page, '하나').getByRole('button', { name: /다음 단계로/ }).tap()
  await expect(card(column(page, '진행 중'), '하나')).toBeAttached()

  await page.getByRole('button', { name: '새 이슈' }).tap()
  await expect(page.getByLabel('빠른 추가')).toBeFocused()

  await card(page, '하나').getByRole('link').tap()
  await expect(panel(page)).toBeVisible()
  await expect.poll(async () => (await panel(page).boundingBox())?.width).toBe(page.viewportSize()?.width)
  await page.goBack()
  await expect(panel(page)).toBeHidden()
})

test('휴대폰 목록은 옆으로 넘치지 않는다', async ({ page, api, project }) => {
  await api.newIssue(project, '아주 긴 제목이 있어도 '.repeat(8), 0, { tags: ['디자인', '관리'], dueDate: '2030-01-01' })
  await page.goto(`/p/${project.key}/list`)
  await expect(page.locator('tbody').getByRole('row')).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
})
