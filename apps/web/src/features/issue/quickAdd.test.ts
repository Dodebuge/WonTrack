import { expect, test } from 'vitest'
import { parseQuickAdd } from './quickAdd'

// core-api 의 QuickAddTests.kt 와 같은 예입니다. 한쪽을 바꾸면 다른 쪽도 바꿉니다.
const wednesday = '2026-12-09'
const due = (text: string, today = wednesday) => parseQuickAdd(`제목 ${text}`, today).dueDate

test('문서의 예시', () => {
  expect(parseQuickAdd('도메인 갱신 !긴급 #관리 금요일', wednesday)).toEqual({
    title: '도메인 갱신',
    priority: 0,
    tags: ['관리'],
    dueDate: '2026-12-11',
  })
})

test('아무 표시가 없으면 전부 제목이고 띄어쓰기는 하나로 줄인다', () => {
  expect(parseQuickAdd('  댓글   기능 붙이기 ', wednesday)).toEqual({ title: '댓글 기능 붙이기', tags: [] })
})

test('우선순위는 이름과 숫자로 쓰고 마지막 것을 따른다', () => {
  const priority = (word: string) => parseQuickAdd(`a ${word}`, wednesday).priority
  expect(['!긴급', '!높음', '!보통', '!낮음'].map(priority)).toEqual([0, 1, 2, 3])
  expect(['!1', '!2', '!3', '!4'].map(priority)).toEqual([0, 1, 2, 3])
  expect(parseQuickAdd('!낮음 a !높음', wednesday)).toEqual({ title: 'a', priority: 1, tags: [] })
})

test.each([
  ['오늘', '2026-12-09'],
  ['내일', '2026-12-10'],
  ['모레', '2026-12-11'],
  ['목요일', '2026-12-10'],
  ['화요일', '2026-12-15'],
  ['수요일', '2026-12-16'],
  ['12/24', '2026-12-24'],
  ['12/9', '2026-12-09'],
  ['12/8', '2027-12-08'],
  ['1/5', '2027-01-05'],
  ['2020-01-05', '2020-01-05'],
])('%s 은 %s', (word, date) => {
  expect(due(word)).toBe(date)
})

test('2월 29일은 다음 윤년이 내년이면 내년이다', () => {
  expect(due('2/29', '2027-05-01')).toBe('2028-02-29')
})

test('해석하지 못한 낱말은 제목에 남는다', () => {
  const text = 'a !몰라 !5 # ! 13/45 2026-02-30 오늘은'
  expect(parseQuickAdd(text, wednesday).title).toBe(text)
})

test('날짜가 여러 개면 마지막 것만 마감이다', () => {
  expect(parseQuickAdd('오늘 할 일 정리 금요일', wednesday)).toEqual({
    title: '오늘 할 일 정리',
    tags: [],
    dueDate: '2026-12-11',
  })
})
