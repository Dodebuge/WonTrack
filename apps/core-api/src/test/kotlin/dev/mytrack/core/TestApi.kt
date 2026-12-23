package dev.mytrack.core

import dev.mytrack.core.user.User
import dev.mytrack.core.user.UserRepository
import dev.mytrack.core.contract.Contracts
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.shouldBe
import org.springframework.boot.test.context.TestComponent
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request
import org.springframework.web.servlet.HandlerMapping
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

/** 테스트마다 새 사용자로 API 를 불러, 공유하는 DB 에서도 서로 섞이지 않게 합니다. */
@TestComponent
class TestApi(
	private val mockMvc: MockMvc,
	private val json: JsonMapper,
	private val users: UserRepository,
	private val jwtEncoder: JwtEncoder,
) {

	fun newUser(): Client {
		val now = Instant.now()
		val user = users.save(User("${UUID.randomUUID()}@example.com", "unused", "테스트", "Asia/Seoul", now))
		val claims = JwtClaimsSet.builder().issuer("mytrack").subject(user.id.toString())
			.issuedAt(now).expiresAt(now.plusSeconds(900)).build()
		val header = JwsHeader.with(SignatureAlgorithm.RS256).build()
		return Client(user.id.toString(), jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).tokenValue)
	}

	inner class Client(val id: String, private val token: String) {

		fun openApiYaml(): String = mockMvc
			.perform(request(HttpMethod.GET, URI.create("/v3/api-docs.yaml")).header("Authorization", "Bearer $token"))
			.andReturn().response.getContentAsString(Charsets.UTF_8)

		fun get(path: String, status: Int = 200) = call(HttpMethod.GET, path, null, status)
		fun post(path: String, body: Any? = null, status: Int = 201, key: String? = null) =
			call(HttpMethod.POST, path, body, status, key)
		fun patch(path: String, body: Any, status: Int = 200) = call(HttpMethod.PATCH, path, body, status)
		fun delete(path: String, status: Int = 204) = call(HttpMethod.DELETE, path, null, status)

		fun newProject(key: String = "BLOG"): JsonNode =
			post("/projects", mapOf("key" to key, "name" to "블로그", "color" to "#0B4F8A"))

		fun newIssue(project: JsonNode, vararg fields: Pair<String, Any?>): JsonNode =
			post("/projects/${project.text("id")}/issues", mapOf("title" to "제목") + fields)

		private fun call(method: HttpMethod, path: String, body: Any?, status: Int, key: String? = null): JsonNode {
			// 이미 인코딩한 쿼리를 다시 인코딩하지 않도록 URI 로 넘깁니다.
			val builder = request(method, URI.create("/api/v1$path")).header("Authorization", "Bearer $token")
			if (key != null) builder.header("Idempotency-Key", key)
			if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))
			val result = mockMvc.perform(builder).andReturn()
			val response = result.response
			val text = response.getContentAsString(Charsets.UTF_8)
			withClue(method, path, text) { response.status shouldBe status }
			if (status >= 400) response.contentType shouldBe MediaType.APPLICATION_PROBLEM_JSON_VALUE
			val responseBody = text.ifEmpty { null }?.let(json::readTree)
			val pattern = result.request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE).toString()
			withClue(method, path, text) {
				Contracts.responseProblems(method.name(), pattern, status, responseBody).shouldBeEmpty()
			}
			return responseBody ?: json.createObjectNode()
		}
	}
}

private fun withClue(method: HttpMethod, path: String, body: String, check: () -> Unit) =
	io.kotest.assertions.withClue("$method $path -> $body", check)

fun JsonNode.text(field: String): String = get(field).asString()
fun JsonNode.int(field: String): Int = get(field).asInt()
fun JsonNode.texts(field: String): List<String> = get(field).values().map { it.asString() }
fun JsonNode.errorFields(): List<String> = get("errors").values().map { it.text("field") }.distinct()

/** [action] 을 1..[count] 로 한꺼번에 시작합니다. */
fun <T> concurrently(count: Int, action: (Int) -> T): List<T> {
	val barrier = CyclicBarrier(count)
	return Executors.newFixedThreadPool(count).use { pool ->
		pool.invokeAll((1..count).map { Callable { barrier.await(); action(it) } }).map { it.get() }
	}
}
