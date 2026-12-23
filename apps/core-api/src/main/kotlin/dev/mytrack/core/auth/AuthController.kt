package dev.mytrack.core.auth

import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.RSAKey
import dev.mytrack.core.common.ApiException
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseCookie
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.CookieValue
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.Duration

class LoginRequest(
	@field:NotBlank(message = "이메일을 입력해 주세요.")
	@field:Size(max = 254, message = "이메일이 너무 깁니다.")
	val email: String,
	@field:NotBlank(message = "비밀번호를 입력해 주세요.")
	@field:Size(max = 200, message = "비밀번호가 너무 깁니다.")
	val password: String,
)

data class TokenResponse(val accessToken: String, val expiresIn: Long, val tokenType: String = "Bearer")

@RestController
class AuthController(
	private val authService: AuthService,
	private val rateLimiter: LoginRateLimiter,
	private val properties: AuthProperties,
	signingKey: RSAKey,
) {

	private val publicJwks: Map<String, Any> = JWKSet(signingKey.toPublicJWK()).toJSONObject()

	@PostMapping("/api/v1/auth/login")
	fun login(@Valid @RequestBody body: LoginRequest, request: HttpServletRequest): ResponseEntity<TokenResponse> {
		val client = request.remoteAddr
		rateLimiter.tryAcquire(client)?.let { wait ->
			throw ApiException(HttpStatus.TOO_MANY_REQUESTS, "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.")
				.apply { headers.set(HttpHeaders.RETRY_AFTER, (wait.toSeconds() + 1).toString()) }
		}
		val result = authService.login(body.email, body.password)
		rateLimiter.reset(client)
		return ResponseEntity.ok()
			.header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken, properties.refreshTokenTtl))
			.body(tokenResponse(result.accessToken))
	}

	@PostMapping("/api/v1/auth/refresh")
	fun refresh(@CookieValue(REFRESH_COOKIE, required = false) token: String?): TokenResponse =
		tokenResponse(authService.refresh(token))

	@PostMapping("/api/v1/auth/logout")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	fun logout(@CookieValue(REFRESH_COOKIE, required = false) token: String?, response: HttpServletResponse) {
		token?.let(authService::logout)
		response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO))
	}

	@GetMapping("/api/.well-known/jwks.json")
	fun jwks(): Map<String, Any> = publicJwks

	private fun tokenResponse(accessToken: String) =
		TokenResponse(accessToken, properties.accessTokenTtl.toSeconds())

	private fun refreshCookie(value: String, maxAge: Duration): String =
		ResponseCookie.from(REFRESH_COOKIE, value)
			.httpOnly(true)
			.secure(properties.secureCookie)
			.sameSite("Strict")
			.path("/api/v1/auth")
			.maxAge(maxAge)
			.build()
			.toString()

	private companion object {
		const val REFRESH_COOKIE = "mytrack_refresh"
	}
}
