package dev.mytrack.core.transfer

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import dev.mytrack.core.int
import dev.mytrack.core.text
import dev.mytrack.core.texts
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import tools.jackson.databind.node.ArrayNode
import tools.jackson.databind.node.ObjectNode

@IntegrationTest
class TransferTests(@Autowired private val api: TestApi, @Autowired private val json: JsonMapper) {

	private val me = api.newUser()

	private fun prototype() = json.readTree(javaClass.getResource("/import/prototype.json")!!.readText()) as ObjectNode
	private fun JsonNode.issue(index: Int) = get("issues").get(index) as ObjectNode
	private fun JsonNode.withoutTime() = (deepCopy() as ObjectNode).apply { remove("exportedAt") }

	/** 이슈 셋과 보관한 프로젝트, 지운 번호, 바꾼 보드 순서가 있는 파일. */
	private fun exported(): JsonNode {
		val blog = me.newProject("BLOG")
		val done = blog.get("states").last().text("id")
		val a = me.newIssue(blog, "title" to "a", "tags" to listOf("기능"), "dueDate" to "2026-12-20", "priority" to 0)
		me.newIssue(blog, "title" to "b", "description" to "본문")
		me.newIssue(blog, "title" to "c", "stateId" to done)
		me.newIssue(blog, "title" to "지울 것")
		me.delete("/issues/BLOG-4")
		me.post("/issues/BLOG-2/move", mapOf("version" to 1, "stateId" to a.get("state").text("id"), "beforeIssueId" to a.text("id")), 200)
		me.patch("/tags/${me.get("/tags").get("items").first().text("id")}", mapOf("color" to "#FF0000"))
		me.post("/projects/${me.newProject("OLD").text("id")}/archive", status = 200)
		return me.get("/export")
	}

	@Test
	fun `내보낸 파일을 가져오면 그대로 복원된다`() {
		val file = exported()
		val other = api.newUser()

		val result = other.post("/import", file, 200)

		listOf("projects", "issues", "tags").map(result::int).shouldContainExactly(2, 3, 1)
		other.get("/export").withoutTime().toPrettyString() shouldBe file.withoutTime().toPrettyString()
		other.get("/issues?sort=rank&state=%ED%95%A0%20%EC%9D%BC").get("items").values().map { it.text("title") }
			.shouldContainExactly("b", "a")
		val blog = other.get("/projects").get("items").single()
		other.newIssue(blog).int("number") shouldBe 5 // 지운 4번을 다시 쓰지 않음
	}

	@Test
	fun `내보내기에는 내 데이터만 있다`() {
		exported()

		val empty = api.newUser().get("/export")

		empty.get("projects").size() shouldBe 0
		empty.get("tags").size() shouldBe 0
	}

	@Test
	fun `시험판 파일을 가져온다`() {
		val result = me.post("/import", prototype(), 200)
		listOf("projects", "issues", "tags").map(result::int).shouldContainExactly(2, 4, 2)

		val doing = me.get("/issues/BLOG-2")
		doing.get("state").text("name") shouldBe "진행 중"
		doing.int("priority") shouldBe 1
		doing.text("dueDate") shouldBe "2026-12-20"
		doing.texts("tags").shouldContainExactly("관리", "기능")
		doing.text("createdAt") shouldBe "2026-11-22T09:00:00Z"
		me.get("/issues/BLOG-5").text("resolvedAt") shouldBe "2026-11-28T09:00:00Z"
		me.get("/issues/BLOG-1").get("resolvedAt").isNull shouldBe true

		me.get("/issues/MOVE-1").int("priority") shouldBe 2 // 생략한 값은 기본값
		me.get("/projects?archived=true").get("items").single().text("key") shouldBe "MOVE"
		me.newIssue(me.get("/projects").get("items").single()).int("number") shouldBe 6
	}

	@Test
	fun `있는 태그는 다시 쓰고 정해 둔 색은 바꾸지 않는다`() {
		val file = exported()
		val other = api.newUser()
		val home = other.newProject("HOME")
		other.newIssue(home, "tags" to listOf("기능"))
		val tag = other.get("/tags").get("items").single()
		other.patch("/tags/${tag.text("id")}", mapOf("color" to "#00FF00"))

		other.post("/import", file, 200)

		val after = other.get("/tags").get("items").single()
		after.text("id") shouldBe tag.text("id")
		after.text("color") shouldBe "#00FF00"
		after.int("issueCount") shouldBe 2
	}

	@Test
	fun `키가 겹치면 아무것도 가져오지 않는다`() {
		me.newProject("MOVE")

		me.post("/import", prototype(), 409).text("detail") shouldContain "MOVE"

		me.get("/projects").get("items").values().map { it.text("key") }.shouldContainExactly("MOVE")
		me.get("/tags").get("items").size() shouldBe 0
	}

	@Test
	fun `잘못된 파일은 이유를 알려주고 아무것도 가져오지 않는다`() {
		fun rejected(change: (ObjectNode) -> Unit) = me.post("/import", prototype().also(change), 400)

		rejected { it.issue(0).put("state", "blocked") }.text("detail") shouldContain "blocked"
		rejected { it.issue(0).put("projectId", "p_9") }.text("detail") shouldContain "p_9"
		rejected { it.issue(1).put("number", 1) }.text("detail") shouldContain "BLOG-1"
		rejected { (it.get("projects").get(1) as ObjectNode).put("key", "BLOG") }.text("detail") shouldContain "BLOG"
		rejected { it.issue(2).put("dueDate", "내일") }.text("detail") shouldContain "issues.2.dueDate"
		rejected { it.issue(2).remove("title") }.text("detail") shouldContain "title"
		rejected { it.issue(3).put("priority", 7) }.get("errors").first().text("field") shouldContain "priority"
		rejected { (it.issue(0).get("tags") as ArrayNode).add(" ") }
		rejected { (it.issue(0).get("tags") as ArrayNode).addNull() }
		me.post("/import", mapOf("hello" to 1), 400)
		me.post("/import", mapOf("format" to "mytrack", "version" to 2), 400).text("detail") shouldContain "버전"

		me.get("/projects").get("items").size() shouldBe 0
		me.get("/tags").get("items").size() shouldBe 0
	}

	@Test
	fun `내보내기 형식도 상태와 번호를 확인한다`() {
		val file = exported()
		fun rejected(change: (ObjectNode) -> Unit) =
			api.newUser().post("/import", file.deepCopy().also { change(it.get("projects").first() as ObjectNode) }, 400)

		rejected { it.issue(0).put("state", "없는 상태") }.text("detail") shouldContain "없는 상태"
		rejected { (it.get("states") as ArrayNode).add(it.get("states").first().deepCopy()) }
		rejected { (it.get("states") as ArrayNode).removeAll() }.get("errors").values().map { it.text("field") }
			.shouldContain("projects[0].states")
	}
}
