import { expect, test } from '@playwright/test'

test('로그인', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('이메일').fill('me@mytrack.local')
  await page.getByLabel('비밀번호').fill('mytrack-local')
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.getByRole('heading', { name: '오늘' })).toBeVisible()
  await page.context().storageState({ path: 'e2e/.auth/user.json' })
})
