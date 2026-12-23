package dev.mytrack.core.event

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.contract.Contracts
import dev.mytrack.core.text
import dev.mytrack.core.texts
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.simple.JdbcClient
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper

@IntegrationTest
class OutboxTests(
	@Autowired private val api: TestApi,
	@Autowired private val jdbc: JdbcClient,
	@Autowired private val json: JsonMapper,
) {

	private val me = api.newUser()
	private val project = me.newProject()
	private val states = project.get("states").values().toList()
	private var seen = 0

	/** 지난번에 본 뒤로 쌓인 이벤트. 모두 계약과 맞아야 합니다. */
	private fun newEvents(): List<JsonNode> {
		val all = jdbc.sql("select payload::text from outbox where payload ->> 'ownerId' = ? order by id")
			.param(me.id).query(String::class.java).list().map { json.readTree(it) }
		all.flatMap(Contracts::eventProblems).shouldBeEmpty()
		return all.drop(seen).also { seen = all.size }
	}

	private fun newTypes() = newEvents().map { it.text("type") }

	@Test
	fun `프로젝트를 바꿀 때마다 이벤트를 남긴다`() {
		val path = "/projects/${project.text("id")}"
		newEvents().single().get("data").get("project").text("key") shouldBe "BLOG"

		me.patch(path, mapOf("version" to 1, "key" to "NEW"))
		me.post("$path/archive", status = 200)
		me.post("$path/archive", status = 200) // 이미 보관됨
		me.post("$path/unarchive", status = 200)
		me.newIssue(project)
		me.delete(path, 409)
		me.delete("$path?confirm=true")

		newTypes().shouldContainExactly(
			"project.updated", "project.archived", "project.updated", "issue.created", "project.deleted",
		)
	}

	@Test
	fun `이슈를 바꾼 내용에 맞는 이벤트를 남긴다`() {
		newEvents()
		val issue = me.newIssue(project, "tags" to listOf("a"))
		newEvents().single().get("data").get("issue") shouldBe issue

		val updated = me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "새 제목", "priority" to 2, "tags" to listOf("b")))
		newEvents().single().get("data").let {
			it.texts("changedFields").shouldContainExactly("title", "tags") // priority 는 그대로
			it.get("issue") shouldBe updated
		}

		val done = me.patch("/issues/BLOG-1", mapOf("version" to 2, "stateId" to states[2].text("id"), "priority" to 0))
		val (moved, changed) = newEvents()
		moved.text("type") shouldBe "issue.state_changed"
		moved.get("data").get("from") shouldBe states[0]
		moved.get("data").get("to") shouldBe states[2]
		moved.get("data").get("resolvedAt") shouldBe done.get("resolvedAt")
		changed.text("type") shouldBe "issue.updated"

		me.delete("/issues/BLOG-1")
		newTypes().shouldContainExactly("issue.deleted")
	}

	@Test
	fun `바뀐 것이 없거나 실패하면 남기지 않는다`() {
		val a = me.newIssue(project)
		val b = me.newIssue(project)
		newEvents()

		me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to a.text("title")))
		me.post( // 칸 안 순서만 바꿈
			"/issues/BLOG-2/move",
			mapOf("version" to 1, "stateId" to states[0].text("id"), "beforeIssueId" to a.text("id")), 200,
		)
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "title" to "늦음"), 409)
		me.post("/issues/bulk", mapOf("ids" to listOf(b.text("id")), "set" to mapOf("addTags" to (1..21).map { "$it" })), 400)
		me.post("/projects/${project.text("id")}/issues", mapOf("title" to "x", "tags" to listOf("")), 400)
		newTypes().shouldBeEmpty()

		me.post("/issues/bulk", mapOf("ids" to listOf(a.text("id"), b.text("id")), "set" to mapOf("stateId" to states[1].text("id"))), 200)
		newTypes().shouldContainExactly("issue.state_changed", "issue.state_changed")
	}

	@Test
	fun `가져온 프로젝트와 이슈도 알린다`() {
		newEvents()
		me.delete("/projects/${project.text("id")}")
		val file = json.readTree(javaClass.getResource("/import/prototype.json")!!.readText())

		me.post("/import", file, 200)

		newTypes().groupingBy { it }.eachCount() shouldBe
			mapOf("project.deleted" to 1, "project.created" to 2, "issue.created" to 4)
	}
}
