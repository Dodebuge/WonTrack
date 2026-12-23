package dev.mytrack.core.issue

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.errorFields
import dev.mytrack.core.int
import dev.mytrack.core.text
import dev.mytrack.core.texts
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.data.repository.findByIdOrNull
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

@IntegrationTest
class IssueTests(@Autowired private val api: TestApi, @Autowired private val issues: IssueRepository) {

	private val me = api.newUser()
	private val project = me.newProject()
	private val stateIds = project.get("states").values().map { it.text("id") }

	@Test
	fun `제목만으로 만들면 나머지는 기본값이다`() {
		val issue = me.newIssue(project, "title" to "  댓글 기능  ")

		issue.text("key") shouldBe "BLOG-1"
		issue.text("title") shouldBe "댓글 기능"
		issue.text("description") shouldBe ""
		issue.get("state").text("name") shouldBe "할 일"
		issue.int("priority") shouldBe 2
		issue.get("dueDate").isNull shouldBe true
		issue.get("tags").size() shouldBe 0
		issue.int("version") shouldBe 1
	}

	@Test
	fun `id 와 키 어느 쪽으로도 같은 이슈를 본다`() {
		val issue = me.newIssue(
			project, "priority" to 1, "dueDate" to "2026-12-20", "tags" to listOf("기능"), "stateId" to stateIds[1],
		)

		issue.text("dueDate") shouldBe "2026-12-20"
		issue.get("state").text("name") shouldBe "진행 중"
		me.get("/issues/${issue.text("id")}") shouldBe issue
		me.get("/issues/BLOG-1") shouldBe issue
	}

	@Test
	fun `동시에 50개를 만들어도 번호가 1부터 50까지 겹치지 않는다`() {
		val created = concurrently(50) { me.newIssue(project, "title" to "이슈 $it", "tags" to listOf("새 태그")) }

		created.map { it.int("number") }.sorted() shouldBe (1..50).toList()
		me.newIssue(project).int("number") shouldBe 51
		me.get("/projects/${project.text("id")}").int("version") shouldBe 1
	}

	@Test
	fun `지운 번호는 다시 쓰지 않는다`() {
		me.newIssue(project)
		me.newIssue(project)

		me.delete("/issues/BLOG-2")
		me.get("/issues/BLOG-2", 404)
		me.delete("/issues/BLOG-2", 404)
		me.newIssue(project).text("key") shouldBe "BLOG-3"
	}

	@Test
	fun `보낸 필드만 바꾸고 마감은 null 로 지운다`() {
		me.newIssue(project, "dueDate" to "2026-12-20", "tags" to listOf("기능", "급함"))

		val renamed = me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "새 제목", "priority" to 0))
		renamed.text("title") shouldBe "새 제목"
		renamed.int("priority") shouldBe 0
		renamed.text("dueDate") shouldBe "2026-12-20"
		renamed.texts("tags").shouldContainExactly("급함", "기능")
		renamed.int("version") shouldBe 2

		val cleared = me.patch("/issues/BLOG-1", mapOf("version" to 2, "dueDate" to null, "tags" to listOf("기능")))
		cleared.get("dueDate").isNull shouldBe true
		cleared.texts("tags").shouldContainExactly("기능")
		cleared.int("version") shouldBe 3
		me.get("/issues/BLOG-1") shouldBe cleared
	}

	@Test
	fun `같은 version 으로 동시에 고치면 하나만 성공한다`() {
		me.newIssue(project)
		me.patch("/issues/BLOG-1", mapOf("title" to "x"), 400).errorFields().shouldContainExactly("version")

		val results = concurrently(8) {
			runCatching { me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "수정 $it")) }
		}

		val winner = results.mapNotNull { it.getOrNull() }.single()
		results.mapNotNull { it.exceptionOrNull()?.message }.forEach { it shouldContain "\"status\":409" }
		me.get("/issues/BLOG-1") shouldBe winner
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "늦음"), 409)
	}

	@Test
	fun `완료하면 완료 시각이 남고 되돌리면 지워진다`() {
		val id = UUID.fromString(me.newIssue(project).text("id"))
		fun resolvedAt() = issues.findByIdOrNull(id).shouldNotBeNull().resolvedAt

		resolvedAt().shouldBeNull()
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "stateId" to stateIds[2]))
		val resolved = resolvedAt().shouldNotBeNull()
		me.patch("/issues/BLOG-1", mapOf("version" to 2, "title" to "완료 뒤 수정"))
		resolvedAt() shouldBe resolved
		me.patch("/issues/BLOG-1", mapOf("version" to 3, "stateId" to stateIds[0]))
		resolvedAt().shouldBeNull()
	}

	@Test
	fun `태그는 대소문자를 가리지 않고 프로젝트끼리 함께 쓴다`() {
		me.newIssue(project, "tags" to listOf("Bug", " bug ", "기능")).texts("tags").shouldContainExactly("Bug", "기능")
		me.newIssue(me.newProject("HOME"), "tags" to listOf("BUG")).texts("tags").shouldContainExactly("Bug")
	}

	@Test
	fun `잘못된 값은 400 이고 번호를 쓰지 않는다`() {
		val path = "/projects/${project.text("id")}/issues"
		me.post(path, mapOf("title" to " ", "priority" to 4), 400)
			.errorFields().shouldContainExactlyInAnyOrder("title", "priority")
		me.post(path, mapOf("title" to "a".repeat(201)), 400)
		me.post(path, mapOf("title" to "x", "dueDate" to "내일"), 400)
		me.post(path, mapOf("title" to "x", "tags" to listOf("")), 400)
		me.post(path, mapOf("title" to "x", "tags" to listOf(null)), 400)
		val otherState = me.newProject("HOME").get("states").first().text("id")
		me.post(path, mapOf("title" to "x", "stateId" to otherState), 400)

		me.newIssue(project).int("number") shouldBe 1
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "stateId" to otherState), 400)
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to " "), 400)
	}

	@Test
	fun `다른 사용자의 이슈와 이상한 키는 404`() {
		val id = me.newIssue(project).text("id")
		val other = api.newUser()

		for (path in listOf("/issues/$id", "/issues/BLOG-1")) {
			other.get(path, 404)
			other.patch(path, mapOf("version" to 1, "title" to "x"), 404)
			other.delete(path, 404)
		}
		me.get("/issues/nope", 404)
		me.get("/issues/BLOG-99999999999", 404)
		me.get("/issues/$id")
	}

	private fun <T> concurrently(count: Int, action: (Int) -> T): List<T> {
		val barrier = CyclicBarrier(count)
		return Executors.newFixedThreadPool(count).use { pool ->
			pool.invokeAll((1..count).map { Callable { barrier.await(); action(it) } }).map { it.get() }
		}
	}
}
