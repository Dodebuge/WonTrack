package dev.mytrack.core.issue

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.concurrently
import dev.mytrack.core.int
import dev.mytrack.core.text
import dev.mytrack.core.texts
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import tools.jackson.databind.JsonNode
import java.util.UUID

@IntegrationTest
class BoardTests(@Autowired private val api: TestApi) {

	private val me = api.newUser()
	private val project = me.newProject()
	private val stateIds = project.get("states").values().map { it.text("id") }
	private val ids = listOf("a", "b", "c").associateWith { me.newIssue(project, "title" to it).text("id") }

	private fun column(state: String) = me.get("/issues?projectId=${project.text("id")}&sort=rank").get("items").values()
		.filter { it.get("state").text("name") == state }.map { it.text("title") }

	private fun move(title: String, state: Int = 0, vararg anchors: Pair<String, String>, status: Int = 200): JsonNode {
		val version = me.get("/issues/${ids[title]}").int("version")
		val body = mapOf("version" to version, "stateId" to stateIds[state]) + anchors.associate { (k, v) -> k to (ids[v] ?: v) }
		return me.post("/issues/${ids[title]}/move", body, status)
	}

	@Test
	fun `앞뒤와 사이와 맨 뒤로 옮긴다`() {
		column("할 일").shouldContainExactly("a", "b", "c")

		move("c", 0, "beforeIssueId" to "a").int("version") shouldBe 2
		column("할 일").shouldContainExactly("c", "a", "b")
		move("c", 0, "afterIssueId" to "a")
		column("할 일").shouldContainExactly("a", "c", "b")
		move("a", 0, "afterIssueId" to "b")
		column("할 일").shouldContainExactly("c", "b", "a")
		move("c")
		column("할 일").shouldContainExactly("b", "a", "c")
		move("c", 0, "afterIssueId" to "b", "beforeIssueId" to "a")
		column("할 일").shouldContainExactly("b", "c", "a")
	}

	@Test
	fun `다른 칸의 원하는 자리로 옮긴다`() {
		move("a", 2).get("state").get("isResolved").asBoolean() shouldBe true
		move("b", 2, "beforeIssueId" to "a")

		column("할 일").shouldContainExactly("c")
		column("완료").shouldContainExactly("b", "a")
		me.get("/projects/${project.text("id")}").int("openIssueCount") shouldBe 1
		me.get("/projects/${project.text("id")}").int("issueCount") shouldBe 3
	}

	@Test
	fun `수정으로 상태를 바꾸면 새 칸 맨 뒤로 간다`() {
		move("c", 1)
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "stateId" to stateIds[1])).int("version") shouldBe 2
		column("진행 중").shouldContainExactly("c", "a")

		me.patch("/issues/BLOG-3", mapOf("version" to 2, "stateId" to stateIds[1])) // 그대로면 자리도 그대로
		column("진행 중").shouldContainExactly("c", "a")
	}

	@Test
	fun `기준이 잘못되면 옮기지 않는다`() {
		move("b", 1)

		move("a", 0, "afterIssueId" to "b", status = 409)
		move("a", 0, "afterIssueId" to UUID.randomUUID().toString(), status = 409)
		move("a", 0, "afterIssueId" to "a", status = 400)
		me.post("/issues/BLOG-1/move", mapOf("version" to 9, "stateId" to stateIds[1]), 409)
		me.post("/issues/BLOG-1/move", mapOf("version" to 1, "stateId" to UUID.randomUUID()), 400)
		api.newUser().post("/issues/${ids["a"]}/move", mapOf("version" to 1, "stateId" to stateIds[1]), 404)
		column("할 일").shouldContainExactly("a", "c")
	}

	@Test
	fun `같은 자리로 동시에 옮겨도 모두 들어간다`() {
		val more = (1..10).map { me.newIssue(project, "title" to "m$it") }

		concurrently(more.size) {
			me.post(
				"/issues/${more[it - 1].text("id")}/move",
				mapOf("version" to 1, "stateId" to stateIds[0], "afterIssueId" to ids["a"]), 200,
			)
		}

		val column = column("할 일")
		column.first() shouldBe "a"
		column.subList(1, 11).shouldContainExactlyInAnyOrder(more.map { it.text("title") })
		column.takeLast(2).shouldContainExactly("b", "c")
	}

	@Test
	fun `여러 개를 한 번에 바꾼다`() {
		me.patch("/issues/BLOG-1", mapOf("version" to 1, "tags" to listOf("old", "keep")))
		val changes = mapOf("stateId" to stateIds[1], "priority" to 0, "addTags" to listOf("new"), "removeTags" to listOf("OLD", "없음"))

		val items = me.post("/issues/bulk", mapOf("ids" to listOf(ids["b"], ids["a"]), "set" to changes), 200).get("items").values()

		items.map { it.text("title") }.shouldContainExactly("b", "a")
		items.map { it.int("priority") }.shouldContainExactly(0, 0)
		items.last().texts("tags").shouldContainExactly("keep", "new")
		items.first() shouldBe me.get("/issues/BLOG-2")
		column("진행 중").shouldContainExactly("b", "a")
		me.get("/tags").get("items").values().map { it.text("name") }.shouldContainExactly("keep", "new", "old")
	}

	@Test
	fun `한 번에 옮기면 고른 순서대로 놓인다`() {
		val shuffled = (1..20).map { me.newIssue(project, "title" to "m$it") }.shuffled()

		me.post("/issues/bulk", mapOf("ids" to shuffled.map { it.text("id") }, "set" to mapOf("stateId" to stateIds[1])), 200)

		column("진행 중") shouldBe shuffled.map { it.text("title") }
	}

	@Test
	fun `하나라도 잘못되면 아무것도 바꾸지 않는다`() {
		val home = me.newIssue(me.newProject("HOME")).text("id")
		val foreign = api.newUser().let { it.newIssue(it.newProject()).text("id") }
		fun bulk(ids: List<Any?>, set: Map<String, Any>, status: Int) =
			me.post("/issues/bulk", mapOf("ids" to ids, "set" to set), status)

		bulk(listOf(ids["a"], foreign), mapOf("priority" to 0), 404)
		bulk(listOf(ids["a"], home), mapOf("stateId" to stateIds[1]), 400)
		bulk(listOf(ids["a"]), mapOf("priority" to 9), 400)
		bulk(listOf(ids["a"]), mapOf("addTags" to (1..21).map { "t$it" }), 400)
		bulk(listOf(ids["a"]), emptyMap(), 400)
		bulk(emptyList(), mapOf("priority" to 0), 400)

		me.get("/issues/BLOG-1").int("version") shouldBe 1
		bulk(listOf(ids["a"], home), mapOf("priority" to 0), 200) // 상태가 아니면 프로젝트가 달라도 됨
	}
}
