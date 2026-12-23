package dev.mytrack.core.issue

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.project.COLOR_MESSAGE
import dev.mytrack.core.project.COLOR_PATTERN
import dev.mytrack.core.user.userId
import jakarta.validation.Valid
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.Optional
import java.util.UUID

private val COLOR = Regex(COLOR_PATTERN)

/** 보내지 않은 필드는 null 입니다. [color] 는 `null` 을 보내 지울 수 있어 Optional 로 구분합니다. */
class UpdateTagRequest(name: String? = null, val color: Optional<String>? = null) {

	@field:Size(min = 1, max = MAX_TAG_LENGTH, message = "태그 이름은 1~${MAX_TAG_LENGTH}자입니다.")
	val name: String? = name?.trim()
}

data class TagResponse(val id: UUID, val name: String, val color: String?, val issueCount: Long)

data class TagListResponse(val items: List<TagResponse>)

@RestController
@RequestMapping("/api/v1/tags")
class TagController(private val tags: TagService) {

	@GetMapping
	fun list(@AuthenticationPrincipal jwt: Jwt) = TagListResponse(tags.list(jwt.userId))

	@PatchMapping("/{id}")
	fun update(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable id: UUID,
		@Valid @RequestBody body: UpdateTagRequest,
	): TagResponse {
		if (body.color?.isPresent == true && !COLOR.matches(body.color.get())) {
			throw ApiException(HttpStatus.BAD_REQUEST, COLOR_MESSAGE)
		}
		return tags.update(jwt.userId, id, body)
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	fun delete(@AuthenticationPrincipal jwt: Jwt, @PathVariable id: UUID) = tags.delete(jwt.userId, id)
}
