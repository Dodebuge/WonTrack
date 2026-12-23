package dev.mytrack.core.auth

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.user.UserRepository
import dev.mytrack.core.user.normalizeEmail
import org.springframework.http.HttpStatus
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Clock
import java.util.Base64
import java.util.HexFormat
import java.util.UUID

class LoginResult(val accessToken: String, val refreshToken: String)

@Service
class AuthService(
	private val users: UserRepository,
	private val refreshTokens: RefreshTokenRepository,
	private val passwordEncoder: PasswordEncoder,
	private val jwtEncoder: JwtEncoder,
	private val properties: AuthProperties,
	private val clock: Clock,
) {

	private val random = SecureRandom()

	/** 없는 이메일도 같은 시간이 걸리게 해, 응답 시간으로 가입 여부를 알 수 없게 합니다. */
	private val dummyHash = checkNotNull(passwordEncoder.encode("dummy"))

	@Transactional
	fun login(email: String, password: String): LoginResult {
		val user = users.findByEmail(normalizeEmail(email))
		val matches = passwordEncoder.matches(password, user?.passwordHash ?: dummyHash)
		if (user == null || !matches) {
			throw ApiException(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호가 올바르지 않습니다.")
		}

		val userId = checkNotNull(user.id)
		val now = clock.instant()
		val token = ByteArray(32).also(random::nextBytes)
			.let { Base64.getUrlEncoder().withoutPadding().encodeToString(it) }
		refreshTokens.deleteExpired(userId, now)
		refreshTokens.save(RefreshToken(userId, sha256(token), now + properties.refreshTokenTtl, now))
		return LoginResult(issueAccessToken(userId), token)
	}

	@Transactional(readOnly = true)
	fun refresh(refreshToken: String?): String {
		val stored = refreshToken?.let { refreshTokens.findByTokenHash(sha256(it)) }
		if (stored == null || stored.expiresAt <= clock.instant()) {
			throw ApiException(HttpStatus.UNAUTHORIZED, "다시 로그인해 주세요.")
		}
		return issueAccessToken(stored.userId)
	}

	@Transactional
	fun logout(refreshToken: String) = refreshTokens.deleteByTokenHash(sha256(refreshToken))

	private fun issueAccessToken(userId: UUID): String {
		val now = clock.instant()
		val claims = JwtClaimsSet.builder()
			.issuer(properties.issuer)
			.subject(userId.toString())
			.issuedAt(now)
			.expiresAt(now + properties.accessTokenTtl)
			.build()
		val header = JwsHeader.with(SignatureAlgorithm.RS256).build()
		return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).tokenValue
	}

	private fun sha256(token: String): String =
		HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.toByteArray()))
}
