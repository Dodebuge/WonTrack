package dev.mytrack.core.project

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.errorFields
import dev.mytrack.core.int
import dev.mytrack.core.text
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import java.util.UUID

@IntegrationTest
class ProjectTests(@Autowired private val api: TestApi) {

	private val me = api.newUser()

	@Test
	fun `프로젝트를 만들면 기본 상태 세 개가 생긴다`() {
		val created = me.newProject()

		created.get("states").values().map { it.text("name") to it.get("isResolved").asBoolean() }
			.shouldContainExactly("할 일" to false, "진행 중" to false, "완료" to true)
		created.int("version") shouldBe 1
		created.int("openIssueCount") shouldBe 0
		me.get("/projects/${created.text("id")}") shouldBe created
	}

	@Test
	fun `잘못된 값은 칸마다 알려준다`() {
		me.post("/projects", mapOf("key" to "blog", "name" to " ", "color" to "red"), 400)
			.errorFields().shouldContainExactlyInAnyOrder("key", "name", "color")
		me.post("/projects", emptyMap<String, Any>(), 400)
			.errorFields().shouldContainExactlyInAnyOrder("key", "name", "color")
	}

	@Test
	fun `키는 사용자 안에서만 겹치지 않으면 된다`() {
		me.newProject("BLOG")
		val other = me.newProject("HOME")

		me.post("/projects", mapOf("key" to "BLOG", "name" to "또", "color" to "#000000"), 409)
		me.patch("/projects/${other.text("id")}", mapOf("version" to 1, "key" to "BLOG"), 409)
		api.newUser().newProject("BLOG")
	}

	@Test
	fun `보낸 필드만 바꾸고 설명은 null 로 지운다`() {
		val path = "/projects/${me.newProject().text("id")}"

		val described = me.patch(path, mapOf("version" to 1, "description" to "설명"))
		described.text("description") shouldBe "설명"
		described.text("name") shouldBe "블로그"

		val renamed = me.patch(path, mapOf("version" to 2, "name" to " 새 이름 ", "key" to "NEW"))
		renamed.text("name") shouldBe "새 이름"
		renamed.text("description") shouldBe "설명"

		me.patch(path, mapOf("version" to 3, "description" to null)).get("description").isNull shouldBe true
	}

	@Test
	fun `version 이 없으면 400, 다르면 409`() {
		val path = "/projects/${me.newProject().text("id")}"

		me.patch(path, mapOf("name" to "x"), 400).errorFields().shouldContainExactly("version")
		me.patch(path, mapOf("version" to 1, "name" to "먼저"))
		me.patch(path, mapOf("version" to 1, "name" to "늦음"), 409)
		me.get(path).text("name") shouldBe "먼저"
	}

	@Test
	fun `목록은 보관 여부로 나누고 열린 이슈만 센다`() {
		val blog = me.newProject("BLOG")
		val old = me.newProject("OLD")
		me.newIssue(blog)
		me.newIssue(blog, "stateId" to blog.get("states").last().text("id"))

		me.post("/projects/${old.text("id")}/archive", status = 200).get("archivedAt").isNull shouldBe false

		val active = me.get("/projects").get("items")
		active.values().map { it.text("key") }.shouldContainExactly("BLOG")
		active.first().int("openIssueCount") shouldBe 1
		active.first().int("issueCount") shouldBe 2
		me.get("/projects?archived=true").get("items").values().map { it.text("key") }.shouldContainExactly("OLD")

		me.post("/projects/${old.text("id")}/unarchive", status = 200).get("archivedAt").isNull shouldBe true
		me.get("/projects").get("items").values().map { it.text("key") }.shouldContainExactly("BLOG", "OLD")
	}

	@Test
	fun `이슈가 있으면 확인을 받아야 지운다`() {
		val project = me.newProject()
		val path = "/projects/${project.text("id")}"
		val issue = me.newIssue(project, "tags" to listOf("기능"))

		me.delete(path, 409).text("detail") shouldContain "1개"
		me.delete("$path?confirm=true")
		me.get(path, 404)
		me.get("/issues/${issue.text("id")}", 404)

		me.delete("/projects/${me.newProject().text("id")}") // 이슈가 없으면 바로
	}

	@Test
	fun `다른 사용자의 프로젝트는 없는 것으로 보인다`() {
		val path = "/projects/${me.newProject().text("id")}"
		val other = api.newUser()

		other.get("/projects").get("items").size() shouldBe 0
		other.get(path, 404)
		other.patch(path, mapOf("version" to 1, "name" to "x"), 404)
		other.post("$path/archive", status = 404)
		other.post("$path/issues", mapOf("title" to "x"), 404)
		other.delete("$path?confirm=true", 404)
		me.get("/projects/${UUID.randomUUID()}", 404)
		me.get("/projects/not-a-uuid", 400)
	}
}
