package dev.mytrack.core.issue

import dev.mytrack.core.user.endOfWeek
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import java.time.LocalDate

class QuickAddTests {

	private val wednesday = LocalDate.of(2026, 12, 9)

	private fun parse(text: String, today: LocalDate = wednesday) = parseQuickAdd(text, today)
	private fun due(text: String, today: LocalDate = wednesday) = parse("제목 $text", today).dueDate?.toString()

	@Test
	fun `문서의 예시`() {
		parse("도메인 갱신 !긴급 #관리 금요일") shouldBe
			QuickAdd("도메인 갱신", 0, listOf("관리"), LocalDate.of(2026, 12, 11))
	}

	@Test
	fun `아무 표시가 없으면 전부 제목이고 띄어쓰기는 하나로 줄인다`() {
		parse("  댓글   기능 붙이기 ") shouldBe QuickAdd("댓글 기능 붙이기", null, emptyList(), null)
	}

	@Test
	fun `우선순위는 이름과 숫자로 쓰고 마지막 것을 따른다`() {
		listOf("!긴급", "!높음", "!보통", "!낮음").map { parse("a $it").priority } shouldBe listOf(0, 1, 2, 3)
		listOf("!1", "!2", "!3", "!4").map { parse("a $it").priority } shouldBe listOf(0, 1, 2, 3)
		parse("!낮음 a !높음") shouldBe QuickAdd("a", 1, emptyList(), null)
	}

	@Test
	fun `상대 날짜와 요일`() {
		due("오늘") shouldBe "2026-12-09"
		due("내일") shouldBe "2026-12-10"
		due("모레") shouldBe "2026-12-11"
		due("목요일") shouldBe "2026-12-10"
		due("화요일") shouldBe "2026-12-15"
		due("수요일") shouldBe "2026-12-16" // 오늘과 같은 요일은 다음 주
	}

	@Test
	fun `날짜는 지났으면 내년으로 본다`() {
		due("12/24") shouldBe "2026-12-24"
		due("12/9") shouldBe "2026-12-09"
		due("12/8") shouldBe "2027-12-08"
		due("1/5") shouldBe "2027-01-05"
		due("2020-01-05") shouldBe "2020-01-05"
		due("2/29", LocalDate.of(2027, 5, 1)) shouldBe "2028-02-29"
	}

	@Test
	fun `해석하지 못한 낱말은 제목에 남는다`() {
		parse("a !몰라 !5 # ! 13/45 2026-02-30 오늘은").title shouldBe "a !몰라 !5 # ! 13/45 2026-02-30 오늘은"
	}

	@Test
	fun `날짜가 여러 개면 마지막 것만 마감이다`() {
		parse("오늘 할 일 정리 금요일") shouldBe QuickAdd("오늘 할 일 정리", null, emptyList(), LocalDate.of(2026, 12, 11))
	}

	@Test
	fun `이번 주는 일요일에 끝난다`() {
		wednesday.endOfWeek() shouldBe LocalDate.of(2026, 12, 13)
		LocalDate.of(2026, 12, 13).endOfWeek() shouldBe LocalDate.of(2026, 12, 13)
		LocalDate.of(2026, 12, 14).endOfWeek() shouldBe LocalDate.of(2026, 12, 20)
	}
}
