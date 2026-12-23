import { daysFromToday, expect, panel, test, toast } from './fixtures.ts'

test('목록을 정렬하고 거르고, 주소로 되살린다', async ({ page, api, project }) => {
  await api.newIssue(project, '낮은 일', 0, { priority: 3 })
  await api.newIssue(project, '급한 일', 0, { priority: 0 })
  await api.newIssue(project, '끝낸 일', 2)
  await page.goto(`/p/${project.key}/list`)
  const titles = page.locator('tbody').getByRole('link')
  await expect(titles).toHaveText(['끝낸 일', '급한 일', '낮은 일'])

  await page.getByRole('button', { name: '우선순위' }).click()
  await expect(titles).toHaveText(['급한 일', '끝낸 일', '낮은 일'])
  await page.getByRole('button', { name: /^우선순위/ }).click()
  await expect(titles).toHaveText(['낮은 일', '끝낸 일', '급한 일'])

  await page.getByText('필터', { exact: true }).click()
  await page.getByRole('group', { name: '상태' }).getByLabel('할 일').click()
  await expect(titles).toHaveText(['낮은 일', '급한 일'])
  await page.getByLabel('검색').fill('급한')
  await expect(titles).toHaveText(['급한 일'])
  await expect(page).toHaveURL(/sort=-priority.*state=.*q=/)

  await page.reload()
  await expect(titles).toHaveText(['급한 일'])
  await expect(page.getByLabel('검색')).toHaveValue('급한')
  await page.getByLabel('검색').fill('없는 말')
  await expect(page.getByText('맞는 이슈가 없습니다.')).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: '필터 지우기' }).last().click()
  await expect(titles).toHaveCount(3)
  await expect(page.getByLabel('검색')).toHaveValue('')
})

test('여러 개를 골라 바꾸고 되돌린다', async ({ page, api, project }) => {
  for (const title of ['하나', '둘', '셋']) await api.newIssue(project, title)
  await page.goto(`/p/${project.key}/list`)
  const row = (title: string) => page.getByRole('row').filter({ hasText: title })
  await row('하나').getByRole('checkbox').check()
  await row('둘').getByRole('checkbox').check()
  await expect(page.getByText('2개 고름')).toBeVisible()

  await page.getByLabel('상태 바꾸기').selectOption('완료')
  await expect(row('하나')).toContainText('완료')
  await expect(row('셋')).toContainText('할 일')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(row('하나')).toContainText('할 일')
  await expect(row('둘')).toContainText('할 일')

  await page.getByLabel('태그 이름').fill('묶음')
  await page.getByRole('button', { name: '붙이기' }).click()
  await expect(row('하나')).toContainText('묶음')
  await expect(row('셋')).not.toContainText('묶음')

  await page.getByRole('group', { name: '고른 이슈 바꾸기' }).getByRole('button', { name: '삭제' }).click()
  await expect(toast(page, '이슈 2개 을(를) 삭제했습니다.')).toBeVisible()
  await expect(page.locator('tbody').getByRole('row')).toHaveCount(1)
})

test('오늘 화면에서 묶어 보여주고 바로 완료한다', async ({ page, api, project }) => {
  await api.newIssue(project, `지난 일 ${project.key}`, 0, { dueDate: daysFromToday(-2) })
  await api.newIssue(project, `오늘 일 ${project.key}`, 0, { dueDate: daysFromToday(0) })
  await api.newIssue(project, `급한 일 ${project.key}`, 0, { priority: 0 })
  await page.goto('/today')
  const group = (title: string) => page.locator('section').filter({ has: page.getByRole('heading', { name: title }) })
  const row = (title: string) => page.getByRole('listitem').filter({ hasText: `${title} ${project.key}` })
  await expect(group('기한 지남')).toContainText(`지난 일 ${project.key}`)
  await expect(group('긴급 (마감 없음)')).toContainText(`급한 일 ${project.key}`)

  await row('오늘 일').getByRole('button', { name: /완료$/ }).click()
  await expect(row('오늘 일')).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(row('오늘 일')).toBeVisible()

  await row('지난 일').getByRole('link').click()
  await expect(panel(page).getByLabel('제목')).toHaveValue(`지난 일 ${project.key}`)
  await page.goBack()
  await expect(page).toHaveURL('/today')
  await expect(panel(page)).toBeHidden()
})
