import { card, column, expect, panel, test, toast } from './fixtures.ts'

test('로그인 → 프로젝트와 이슈 만들기 → 끌기 → 완료', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const page = await context.newPage()
  await page.goto('/projects/new')
  await page.getByLabel('이메일').fill('me@mytrack.local')
  await page.getByLabel('비밀번호').fill('mytrack-local')
  await page.keyboard.press('Enter')

  const key = `F${Date.now().toString(36).slice(-6).toUpperCase()}`
  await page.getByLabel('이름').fill(`흐름 ${key}`)
  await page.getByRole('textbox', { name: '키' }).fill(key)
  await page.getByRole('button', { name: '만들기' }).click()

  // 빈 프로젝트에서는 바로 적을 수 있습니다.
  await expect(page.getByLabel('빠른 추가')).toBeFocused()
  await page.keyboard.type('도메인 갱신 !긴급 #관리 내일')
  await expect(page.getByLabel('해석 결과')).toContainText('긴급#관리')
  await page.keyboard.press('Enter')
  await expect(card(column(page, '할 일'), '도메인 갱신')).toContainText(/관리.*긴급.*D-1/s)
  await expect(page.getByLabel('빠른 추가')).toHaveValue('')

  await card(page, '도메인 갱신').dragTo(column(page, '완료'), { steps: 10 })
  await expect(card(column(page, '완료'), '도메인 갱신')).toBeVisible()
  await expect(toast(page, `'완료'(으)로 옮겼습니다`)).toBeVisible()

  await page.reload()
  await expect(card(column(page, '완료'), '도메인 갱신')).toBeVisible()
  await context.close()
})

test('끊긴 채로 끌면 원래 자리로 돌아온다', async ({ page, api, project, context }) => {
  await api.newIssue(project, '하나')
  await page.goto(`/p/${project.key}/board`)
  await expect(card(page, '하나')).toBeVisible()
  await context.route('**/api/**', (route) => route.abort())

  await card(page, '하나').dragTo(column(page, '진행 중'), { steps: 10 })

  await expect(page.getByRole('alert')).toContainText('옮기지 못했습니다')
  await expect(card(column(page, '할 일'), '하나')).toBeVisible()
})

test('끌어서 순서를 바꾸면 새로고침해도 그대로다', async ({ page, api, project }) => {
  for (const title of ['하나', '둘', '셋']) await api.newIssue(project, title)
  await page.goto(`/p/${project.key}/board`)
  const cards = column(page, '할 일').getByRole('article')
  await expect(cards).toHaveCount(3)

  const saved = page.waitForResponse((response) => response.url().includes('/move') && response.ok())
  await card(page, '셋').dragTo(card(page, '하나'), { steps: 10 })
  await saved

  for (const reload of [false, true]) {
    if (reload) await page.reload()
    await expect(cards).toContainText(['셋', '하나', '둘'])
  }
})

test('칸에 추가하고, 단축키로 이동하고 옮기고 연다', async ({ page, api, project }) => {
  await api.newIssue(project, '하나')
  await page.goto(`/p/${project.key}/board`)
  await page.getByRole('button', { name: '진행 중에 추가' }).click()
  await page.keyboard.type('둘 !높음')
  await page.keyboard.press('Enter')
  await expect(card(column(page, '진행 중'), '둘')).toContainText('높음')
  await page.keyboard.press('Escape')

  await page.keyboard.press('j')
  await expect(card(page, '하나')).toBeFocused()
  await page.keyboard.press('l')
  await expect(card(page, '둘')).toBeFocused()
  await page.keyboard.press(']')
  await expect(card(column(page, '완료'), '둘')).toBeFocused()
  await expect(toast(page, `'완료'(으)로 옮겼습니다`)).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(card(column(page, '진행 중'), '둘')).toBeVisible()

  await card(page, '하나').focus()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(card(page, '하나')).toBeFocused()

  await page.keyboard.press('n')
  await expect(page.getByLabel('빠른 추가')).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('/')
  await expect(page.getByLabel('검색')).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog', { name: '단축키' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('l')
  await expect(page).toHaveURL(`/p/${project.key}/list`)
  await page.keyboard.press('b')
  await expect(page).toHaveURL(`/p/${project.key}/board`)
  await page.keyboard.press('t')
  await expect(page).toHaveURL('/today')
})
