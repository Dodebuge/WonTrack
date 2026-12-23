package dev.mytrack.core.user

import dev.mytrack.core.common.ApiException
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class MeResponse(val id: UUID, val email: String, val displayName: String, val timezone: String)

@RestController
class MeController(private val users: UserRepository) {

	@GetMapping("/api/v1/me")
	fun me(@AuthenticationPrincipal jwt: Jwt): MeResponse {
		val user = users.findByIdOrNull(UUID.fromString(jwt.subject))
			?: throw ApiException(HttpStatus.UNAUTHORIZED, "사용자를 찾을 수 없습니다.")
		return MeResponse(checkNotNull(user.id), user.email, user.displayName, user.timezone)
	}
}
