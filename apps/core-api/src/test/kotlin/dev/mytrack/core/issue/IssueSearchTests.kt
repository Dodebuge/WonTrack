package dev.mytrack.core.issue

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.text
import dev.mytrack.core.user.endOfWeek
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import tools.jackson.databind.JsonNode
import java.net.URLEncoder
import java.time.LocalDate
import java.time.ZoneId

@IntegrationTest
class IssueSearchTests(@Autowired private val api: TestApi) {

	private val me = api.newUser()
	private val project = me.newProject()
	private val today = LocalDate.now(ZoneId.of("Asia/Seoul"))

	private fun add(title: String, vararg fields: Pair<String, Any?>) =
		me.newIssue(project, "title" to title, *fields)

	private fun search(vararg params: Pair<String, Any>): JsonNode =
		me.get("/issues?" + params.joinToString("&") { (k, v) -> "$k=${URLEncoder.encode("$v", Charsets.UTF_8).replace("+", "%20")}" })

	private fun titles(vararg params: Pair<String, Any>) = titles(search(*params).get("items"))
	private fun titles(items: JsonNode) = items.values().map { it.text("title") }

	@Test
	fun `제목과 설명과 키에서 부분 일치로 찾는다`() {
		add("댓글기능 붙이기")
		add("디자인", "description" to "새 기능 화면")
		add("100% 완성")
		add("Fix Login")

		titles("q" to "기능").shouldContainExactlyInAnyOrder("댓글기능 붙이기", "디자인")
		titles("q" to "기능 화면").shouldContainExactly("디자인")
		titles("q" to "blog-3").shouldContainExactly("100% 완성")
		titles("q" to "login").shouldContainExactly("Fix Login")
		titles("q" to "%").shouldContainExactly("100% 완성")
		titles("q" to "_").shouldContainExactly()
		titles("q" to "!").shouldContainExactly()
	}

	@Test
	fun `조건을 함께 쓰면 모두 맞는 것만 나온다`() {
		val done = project.get("states").last().text("id")
		add("a", "priority" to 0, "tags" to listOf("버그", "Web"))
		add("b", "priority" to 1, "tags" to listOf("web"))
		add("c", "priority" to 1, "stateId" to done)

		titles("priority" to "0,1", "sort" to "created").shouldContainExactly("a", "b", "c")
		titles("tag" to "WEB").shouldContainExactlyInAnyOrder("a", "b")
		titles("tag" to "web", "priority" to 1).shouldContainExactly("b")
		titles("state" to "할 일,완료", "priority" to 1).shouldContainExactlyInAnyOrder("b", "c")
		titles("resolved" to true).shouldContainExactly("c")
		titles("resolved" to false).shouldContainExactlyInAnyOrder("a", "b")
		search("tag" to "버그").get("items").first().get("tags").size() shouldBe 2
	}

	@Test
	fun `마감으로 거른다`() {
		val done = project.get("states").last().text("id")
		add("지남", "dueDate" to today.minusDays(1))
		add("지났지만 완료", "dueDate" to today.minusDays(1), "stateId" to done)
		add("오늘", "dueDate" to today)
		add("일요일", "dueDate" to today.endOfWeek())
		add("다음 주", "dueDate" to today.endOfWeek().plusDays(1))
		add("없음")

		titles("due" to "overdue").shouldContainExactly("지남")
		titles("due" to "week").shouldContainExactlyInAnyOrder("오늘", "일요일")
		titles("due" to "none").shouldContainExactly("없음")
		titles("due" to "${today.minusDays(1)}..${today.minusDays(1)}")
			.shouldContainExactlyInAnyOrder("지남", "지났지만 완료")
		titles("due" to "today").contains("오늘") shouldBe true
	}

	@Test
	fun `정렬마다 한 쪽씩 넘겨도 빠지거나 겹치지 않는다`() {
		add("a", "priority" to 3, "dueDate" to today)
		add("b", "priority" to 1)
		add("c", "priority" to 1, "dueDate" to today.plusDays(1))
		add("d", "priority" to 0)
		add("e", "priority" to 1, "dueDate" to today)
		me.patch("/issues/BLOG-2", mapOf("version" to 1, "title" to "b"))

		fun pages(sort: String): List<String> {
			val titles = mutableListOf<String>()
			var cursor: String? = null
			do {
				val page = search(*listOfNotNull("sort" to sort, "limit" to 2, cursor?.let { "cursor" to it }).toTypedArray())
				titles += titles(page.get("items"))
				cursor = page.get("nextCursor").takeUnless { it.isNull }?.asString()
			} while (cursor != null)
			return titles
		}

		pages("created").shouldContainExactly("a", "b", "c", "d", "e")
		pages("-created").shouldContainExactly("e", "d", "c", "b", "a")
		pages("priority").shouldContainExactly("d", "b", "c", "e", "a")
		pages("due").shouldContainExactly("a", "e", "c", "b", "d")
		pages("-due").shouldContainExactly("c", "e", "a", "d", "b")
		pages("-updated").shouldContainExactly("b", "e", "d", "c", "a")
		pages("rank").shouldContainExactly("a", "b", "c", "d", "e")
		titles().shouldContainExactly("e", "d", "c", "b", "a")
	}

	@Test
	fun `프로젝트를 안 고르면 보관한 것은 빼고 내 것만 나온다`() {
		add("블로그")
		val old = me.newProject("OLD")
		me.newIssue(old, "title" to "옛날")
		me.post("/projects/${old.text("id")}/archive", status = 200)

		titles().shouldContainExactly("블로그")
		titles("projectId" to old.text("id")).shouldContainExactly("옛날")
		val other = api.newUser()
		other.get("/issues").get("items").size() shouldBe 0
		other.get("/issues?projectId=${project.text("id")}").get("items").size() shouldBe 0
	}

	@Test
	fun `잘못된 쿼리는 400`() {
		repeat(2) { add("x") }
		val cursor = search("limit" to 1).text("nextCursor")

		for (query in listOf(
			"sort=title", "due=soon", "due=2026-12-01..", "due=2026-02-30..2026-03-01", "limit=0", "limit=101",
			"cursor=abc", "sort=due&cursor=$cursor", "priority=high", "projectId=1",
		)) {
			me.get("/issues?$query", 400).toString() shouldNotContain "Exception"
		}
	}

	@Test
	fun `오늘 화면은 이슈를 한 묶음에만 넣는다`() {
		val done = project.get("states").last().text("id")
		add("지남", "dueDate" to today.minusDays(3), "priority" to 0)
		add("오늘", "dueDate" to today)
		add("일요일", "dueDate" to today.endOfWeek())
		add("다음 주", "dueDate" to today.endOfWeek().plusDays(1), "priority" to 0)
		add("긴급", "priority" to 0)
		add("보통")
		add("완료", "dueDate" to today, "stateId" to done)
		val old = me.newProject("OLD")
		me.newIssue(old, "title" to "보관", "dueDate" to today)
		me.post("/projects/${old.text("id")}/archive", status = 200)

		val result = me.get("/today")
		val isSunday = today == today.endOfWeek()
		titles(result.get("overdue")).shouldContainExactly("지남")
		titles(result.get("dueToday")) shouldBe if (isSunday) listOf("오늘", "일요일") else listOf("오늘")
		titles(result.get("dueThisWeek")) shouldBe if (isSunday) emptyList() else listOf("일요일")
		titles(result.get("urgentNoDue")).shouldContainExactly("긴급")
	}
}
