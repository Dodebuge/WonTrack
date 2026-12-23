import { card, column, expect, panel, test, toast } from './fixtures.ts'

test('패널에서 고치면 저장 버튼 없이 저장되고 보드에도 보인다', async ({ page, api, project }) => {
  const issue = await api.newIssue(project, '댓글')
  await page.goto(`/p/${project.key}/board`)
  await card(page, '댓글').click()
  await expect(page).toHaveURL(`/issue/${issue.key}`)

  await panel(page).getByLabel('제목').fill('댓글 기능')
  await panel(page).getByLabel('우선순위').selectOption('긴급')
  await panel(page).getByLabel('마감').fill('2030-12-24')
  await panel(page).getByLabel('태그 추가').fill('기능')
  await page.keyboard.press('Enter')
  await panel(page).getByRole('textbox', { name: '설명', exact: true }).fill('# 할 일\n\n- [x] 표\n\n<img src=x onerror=alert(1)>')
  await panel(page).getByRole('button', { name: '미리보기' }).click()
  await expect(panel(page).getByRole('heading', { name: '할 일' })).toBeVisible()
  await expect(panel(page).getByRole('checkbox')).toBeChecked()
  await expect(panel(page).locator('img')).toHaveCount(0)

  await expect(card(page, '댓글 기능')).toContainText(/기능.*긴급.*2030년 12월 24일/s)
  await panel(page).getByLabel('상태').selectOption('진행 중')
  await expect(card(column(page, '진행 중'), '댓글 기능')).toBeVisible()
  await toast(page, /'진행 중'\(으\)로 바꿨습니다/).waitFor()
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(panel(page).getByLabel('상태')).toHaveValue(project.states[0].id)

  // 바깥을 누르면 닫히고, 새로고침해도 남아 있습니다.
  await page.getByRole('main').getByRole('heading', { level: 1 }).click()
  await expect(page).toHaveURL(`/p/${project.key}/board`)
  await page.goto(`/issue/${issue.key}`)
  await expect(panel(page).getByLabel('제목')).toHaveValue('댓글 기능')
  await expect(panel(page).getByLabel('마감')).toHaveValue('2030-12-24')
  await expect(card(page, '댓글 기능')).toBeVisible() // 주소로 바로 와도 뒤에 보드
})

test('쓰다가 바로 닫아도 저장된다', async ({ page, api, project }) => {
  const issue = await api.newIssue(project, '메모')
  await page.goto(`/issue/${issue.key}`)
  await panel(page).getByRole('textbox', { name: '설명', exact: true }).fill('닫기 직전')
  await panel(page).getByRole('button', { name: '닫기' }).click()
  await expect(panel(page)).toBeHidden()

  await expect
    .poll(async () => (await api.send<{ description: string }>('GET', `/issues/${issue.key}`)).description)
    .toBe('닫기 직전')
})

test('같은 설명을 다른 곳에서 먼저 고쳤으면 알리고 내 글을 남긴다', async ({ page, api, project }) => {
  const issue = await api.newIssue(project, '메모')
  await page.goto(`/issue/${issue.key}`)
  await expect(panel(page).getByRole('textbox', { name: '설명', exact: true })).toBeVisible()
  await api.send('PATCH', `/issues/${issue.key}`, { version: issue.version, description: '다른 기기' })

  await panel(page).getByRole('textbox', { name: '설명', exact: true }).fill('내가 쓴 글')

  await expect(panel(page).getByRole('alert')).toContainText('다른 곳에서 바뀌었습니다')
  await expect(panel(page).getByRole('textbox', { name: '설명', exact: true })).toHaveValue('다른 기기')
  await expect(panel(page).getByLabel('내가 쓴 설명')).toHaveValue('내가 쓴 글')
})

test('삭제하고 되돌리면 같은 내용으로 다시 생긴다', async ({ page, api, project }) => {
  await api.newIssue(project, '지울 것', 1, { priority: 0, tags: ['임시'] })
  await page.goto(`/p/${project.key}/board`)
  await card(page, '지울 것').click()
  await panel(page).getByRole('button', { name: '삭제' }).click()
  await expect(panel(page)).toBeHidden()
  await expect(card(page, '지울 것')).toBeHidden()

  await page.getByRole('button', { name: '되돌리기' }).click()

  await expect(card(column(page, '진행 중'), '지울 것')).toContainText(new RegExp(`${project.key}-2.*임시.*긴급`, 's'))
})

test('이슈가 있는 프로젝트는 개수를 보여주고 한 번 더 확인해 지운다', async ({ page, api, project }) => {
  await api.newIssue(project, '하나')
  await api.newIssue(project, '둘', 2)
  await page.goto(`/p/${project.key}/settings`)
  await page.getByRole('button', { name: '프로젝트 삭제' }).click()
  await page.getByRole('button', { name: '이슈 2개와 함께 삭제' }).click()

  await expect(page).toHaveURL('/all/board')
  await expect(page.getByRole('link', { name: new RegExp(`^${project.name}`) })).toHaveCount(0)
})
