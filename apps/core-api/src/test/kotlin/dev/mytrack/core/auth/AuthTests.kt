package dev.mytrack.core.auth

import com.nimbusds.jose.crypto.RSASSAVerifier
import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jwt.SignedJWT
import dev.mytrack.core.ADMIN_EMAIL
import dev.mytrack.core.ADMIN_PASSWORD
import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.contract.Contracts
import dev.mytrack.core.user.UserRepository
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldNotContain
import io.kotest.matchers.string.shouldStartWith
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.json.JsonMapper
import java.security.MessageDigest
import java.time.Duration
import java.time.Instant
import java.util.HexFormat
import java.util.concurrent.atomic.AtomicInteger

@IntegrationTest
class AuthTests(
	@Autowired private val mockMvc: MockMvc,
	@Autowired private val json: JsonMapper,
	@Autowired private val users: UserRepository,
	@Autowired private val refreshTokens: RefreshTokenRepository,
	@Autowired private val jwtEncoder: JwtEncoder,
) {

	@Test
	fun `로그인한 토큰으로 내 정보를 본다`() {
		me(accessToken(login())).andExpect {
			status { isOk() }
			jsonPath("$.email") { value(ADMIN_EMAIL) }
			jsonPath("$.timezone") { value("Asia/Seoul") }
			jsonPath("$.passwordHash") { doesNotExist() }
		}
	}

	@Test
	fun `이메일은 대소문자와 앞뒤 공백을 가리지 않는다`() {
		login(email = " ADMIN@example.com ").andExpect { status { isOk() } }
	}

	@Test
	fun `비밀번호는 Argon2id 로 저장한다`() {
		users.findByEmail(ADMIN_EMAIL).shouldNotBeNull().passwordHash shouldStartWith "\$argon2id\$"
	}

	@Test
	fun `비밀번호가 틀린 경우와 없는 이메일은 같은 응답을 준다`() {
		val wrongPassword = login(password = "wrong").andExpectProblem(401)
		val unknownEmail = login(email = "nobody@example.com").andExpectProblem(401)

		unknownEmail.body() shouldBe wrongPassword.body()
	}

	@Test
	fun `빈 값은 어떤 칸이 잘못됐는지 알려준다`() {
		login(email = "").andExpectProblem(400).andExpect {
			jsonPath("$.errors.length()") { value(1) }
			jsonPath("$.errors[0].field") { value("email") }
		}
	}

	@Test
	fun `다섯 번 실패하면 맞는 비밀번호도 막는다`() {
		val ip = newIp()
		repeat(5) { login(password = "wrong", ip = ip).andExpectProblem(401) }

		login(ip = ip).andExpectProblem(429).andExpect { header { exists("Retry-After") } }
		login().andExpect { status { isOk() } } // 다른 IP
	}

	@Test
	fun `토큰이 없거나 깨졌거나 만료되면 401`() {
		mockMvc.get("/api/v1/me").andExpectProblem(401).andExpect { header { exists("WWW-Authenticate") } }
		me("not-a-jwt").andExpectProblem(401)
		me(sign(issuer = "mytrack", expiresAt = Instant.now() - Duration.ofMinutes(5))).andExpectProblem(401)
		me(sign(issuer = "other", expiresAt = Instant.now() + Duration.ofMinutes(5))).andExpectProblem(401)
	}

	@Test
	fun `리프레시 쿠키로 새 토큰을 받고 로그아웃하면 더는 못 받는다`() {
		val cookie = login().refreshCookie()
		cookie.isHttpOnly shouldBe true
		cookie.secure shouldBe true
		cookie.path shouldBe "/api/v1/auth"
		cookie.getAttribute("SameSite") shouldBe "Strict"

		me(accessToken(refresh(cookie))).andExpect { status { isOk() } }

		mockMvc.post("/api/v1/auth/logout") { cookie(cookie) }.andExpect {
			status { isNoContent() }
			cookie { maxAge("mytrack_refresh", 0) }
		}
		refresh(cookie).andExpectProblem(401)
	}

	@Test
	fun `리프레시 쿠키가 없거나 모르는 값이거나 만료되면 401`() {
		mockMvc.post("/api/v1/auth/refresh").andExpectProblem(401)
		refresh(Cookie("mytrack_refresh", "unknown")).andExpectProblem(401)

		val userId = users.findByEmail(ADMIN_EMAIL).shouldNotBeNull().id.shouldNotBeNull()
		val past = Instant.now() - Duration.ofSeconds(1)
		val hash = HexFormat.of()
			.formatHex(MessageDigest.getInstance("SHA-256").digest("expired".toByteArray()))
		refreshTokens.save(RefreshToken(userId, hash, past, past))
		refresh(Cookie("mytrack_refresh", "expired")).andExpectProblem(401)
	}

	@Test
	fun `공개된 JWKS 만으로 토큰을 검증할 수 있고 개인키는 없다`() {
		val token = SignedJWT.parse(accessToken(login()))
		val body = mockMvc.get("/api/.well-known/jwks.json").andExpect { status { isOk() } }.body()

		val key = JWKSet.parse(body).getKeyByKeyId(token.header.keyID).shouldNotBeNull().toRSAKey()
		token.verify(RSASSAVerifier(key)) shouldBe true
		key.isPrivate shouldBe false
		body shouldNotContain "\"d\""
	}

	@Test
	fun `인증 응답도 명세와 같다`() {
		fun check(method: String, path: String, status: Int, result: ResultActionsDsl) =
			Contracts.responseProblems(method, path, status, result.body().ifEmpty { null }?.let(json::readTree)).shouldBeEmpty()

		val login = login()
		check("post", "/api/v1/auth/login", 200, login)
		check("post", "/api/v1/auth/login", 401, login(password = "wrong"))
		check("get", "/api/v1/me", 200, me(accessToken(login)))
		check("get", "/api/.well-known/jwks.json", 200, mockMvc.get("/api/.well-known/jwks.json"))
		check("post", "/api/v1/auth/refresh", 200, refresh(login.refreshCookie()))
		check("post", "/api/v1/auth/logout", 204, mockMvc.post("/api/v1/auth/logout"))
	}

	private fun login(
		email: String = ADMIN_EMAIL,
		password: String = ADMIN_PASSWORD,
		ip: String = newIp(),
	) = mockMvc.post("/api/v1/auth/login") {
		contentType = MediaType.APPLICATION_JSON
		content = json.writeValueAsString(mapOf("email" to email, "password" to password))
		with { it.apply { remoteAddr = ip } }
	}

	private fun me(token: String) = mockMvc.get("/api/v1/me") { header("Authorization", "Bearer $token") }

	private fun refresh(cookie: Cookie) = mockMvc.post("/api/v1/auth/refresh") { cookie(cookie) }

	private fun sign(issuer: String, expiresAt: Instant): String = jwtEncoder.encode(
		JwtEncoderParameters.from(
			JwsHeader.with(SignatureAlgorithm.RS256).build(),
			JwtClaimsSet.builder().issuer(issuer).subject("x")
				.issuedAt(expiresAt - Duration.ofMinutes(15)).expiresAt(expiresAt).build(),
		),
	).tokenValue

	private fun accessToken(result: ResultActionsDsl): String =
		json.readTree(result.andExpect { status { isOk() } }.body()).get("accessToken").asString()

	private fun ResultActionsDsl.refreshCookie(): Cookie =
		andReturn().response.getCookie("mytrack_refresh").shouldNotBeNull()

	private fun ResultActionsDsl.body(): String = andReturn().response.contentAsString

	private fun ResultActionsDsl.andExpectProblem(status: Int) = andExpect {
		status { isEqualTo(status) }
		content { contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON) }
		jsonPath("$.status") { value(status) }
		jsonPath("$.detail") { isNotEmpty() }
	}

	private companion object {
		val ipCounter = AtomicInteger()

		/** 로그인 제한이 테스트끼리 섞이지 않게 요청마다 다른 IP 를 씁니다. */
		fun newIp() = ipCounter.incrementAndGet().let { "10.0.${it / 256}.${it % 256}" }
	}
}
