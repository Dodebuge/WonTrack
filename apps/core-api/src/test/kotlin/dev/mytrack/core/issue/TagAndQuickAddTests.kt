package dev.mytrack.core.issue

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.concurrently
import dev.mytrack.core.int
import dev.mytrack.core.text
import dev.mytrack.core.texts
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.simple.JdbcClient
import java.time.LocalDate
import java.time.ZoneId

@IntegrationTest
class TagAndQuickAddTests(@Autowired private val api: TestApi, @Autowired private val jdbc: JdbcClient) {

	private val me = api.newUser()
	private val project = me.newProject()
	private val issuesPath = "/projects/${project.text("id")}/issues"

	private fun tags() = me.get("/tags").get("items").values()

	@Test
	fun `태그 목록은 사용 수를 함께 준다`() {
		me.newIssue(project, "tags" to listOf("기능", "버그"))
		me.newIssue(project, "tags" to listOf("버그"))

		tags().map { it.text("name") to it.int("issueCount") }.shouldContainExactly("기능" to 1, "버그" to 2)
	}

	@Test
	fun `태그 이름과 색을 바꾸고 지운다`() {
		me.newIssue(project, "tags" to listOf("a", "b"))
		val (a, b) = tags().map { "/tags/${it.text("id")}" }

		me.patch(a, mapOf("color" to "#FF0000")).text("color") shouldBe "#FF0000"
		val renamed = me.patch(a, mapOf("name" to " A "))
		renamed.text("name") shouldBe "A"
		renamed.text("color") shouldBe "#FF0000"
		renamed.int("issueCount") shouldBe 1
		me.patch(a, mapOf("color" to null)).get("color").isNull shouldBe true

		me.patch(b, mapOf("name" to "a"), 409)
		me.patch(b, mapOf("name" to " "), 400)
		me.patch(b, mapOf("color" to "red"), 400)
		api.newUser().patch(b, mapOf("name" to "x"), 404)
		api.newUser().delete(b, 404)

		me.delete(b)
		me.delete(b, 404)
		me.get("/issues/BLOG-1").texts("tags").shouldContainExactly("A")
	}

	@Test
	fun `한 줄로 이슈를 만든다`() {
		fun quick(text: String, status: Int = 201) =
			me.post("/issues/quick", mapOf("projectId" to project.text("id"), "text" to text), status)

		val issue = quick("도메인 갱신 !긴급 #관리 내일")
		issue.text("title") shouldBe "도메인 갱신"
		issue.int("priority") shouldBe 0
		issue.texts("tags").shouldContainExactly("관리")
		issue.text("dueDate") shouldBe LocalDate.now(ZoneId.of("Asia/Seoul")).plusDays(1).toString()

		quick("!긴급 #관리", 400)
		quick(" ", 400)
		quick("가".repeat(201), 400)
		quick((1..21).joinToString(" ", "제목 ") { "#t$it" }, 400)
	}

	@Test
	fun `같은 Idempotency-Key 로 다시 보내면 처음 응답을 돌려준다`() {
		val body = mapOf("title" to "한 번만", "dueDate" to "2026-12-20", "tags" to listOf("기능"))

		val first = me.post(issuesPath, body, key = "k1")
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "바뀜"))
		me.post(issuesPath, body, key = "k1") shouldBe first

		me.post(issuesPath, body + ("title" to "다름"), 422, key = "k1")
		me.post(issuesPath, body, key = "k2").int("number") shouldBe 2
		me.post(issuesPath, body, 400, key = "x".repeat(201))
		val other = api.newUser()
		other.post("/projects/${other.newProject().text("id")}/issues", body, key = "k1").text("id") shouldNotBe first.text("id")
	}

	@Test
	fun `프로젝트와 빠른 추가에도 Idempotency-Key 를 쓴다`() {
		val home = mapOf("key" to "HOME", "name" to "집", "color" to "#000000")
		me.post("/projects", home, key = "p") shouldBe me.post("/projects", home, key = "p")
		val quick = mapOf("projectId" to project.text("id"), "text" to "a !1 오늘")
		me.post("/issues/quick", quick, key = "q") shouldBe me.post("/issues/quick", quick, key = "q")
	}

	@Test
	fun `실패한 요청의 키는 다시 쓸 수 있고 하루가 지나면 잊는다`() {
		me.post(issuesPath, mapOf("title" to "x", "tags" to listOf("")), 400, key = "k")
		me.post(issuesPath, mapOf("title" to "x"), key = "k").int("number") shouldBe 1

		jdbc.sql(
			"""
			update idempotency_keys set created_at = now() - interval '25 hours'
			where owner_id = (select owner_id from projects where id = ?::uuid)
			""",
		).param(project.text("id")).update() shouldBe 1
		me.post(issuesPath, mapOf("title" to "x"), key = "k").int("number") shouldBe 2
	}

	@Test
	fun `같은 키가 동시에 와도 하나만 만든다`() {
		val results = concurrently(8) { me.post(issuesPath, mapOf("title" to "x"), key = "same") }

		results.distinct().size shouldBe 1
		me.get("/issues").get("items").size() shouldBe 1
	}
}
