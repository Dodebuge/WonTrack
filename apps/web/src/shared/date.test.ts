import { expect, test } from 'vitest'
import { dateIn, describeDue } from './date'

test('오늘은 사용자 시간대로 정한다', () => {
  const now = new Date('2026-12-31T15:30:00Z')
  expect(dateIn('Asia/Seoul', now)).toBe('2027-01-01')
  expect(dateIn('America/New_York', now)).toBe('2026-12-31')
})

test.each([
  ['2026-12-21', '2일 지남', 'overdue'],
  ['2026-12-23', '오늘 마감', 'soon'],
  ['2026-12-26', 'D-3', 'soon'],
  ['2026-12-27', '12월 27일', 'later'],
  ['2027-01-05', '2027년 1월 5일', 'later'],
])('마감 %s 은 %s', (dueDate, label, tone) => {
  expect(describeDue(dueDate, '2026-12-23', false)).toEqual({ label, tone })
})

test('완료한 이슈는 지났어도 날짜만 보여준다', () => {
  expect(describeDue('2026-12-21', '2026-12-23', true)).toEqual({ label: '12월 21일', tone: 'later' })
})
