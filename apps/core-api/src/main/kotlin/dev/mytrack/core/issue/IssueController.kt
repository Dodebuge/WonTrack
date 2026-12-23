package dev.mytrack.core.issue

import dev.mytrack.core.project.StateResponse
import dev.mytrack.core.user.userId
import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.time.LocalDate
import java.util.Optional
import java.util.UUID

private const val TITLE_MESSAGE = "제목은 1~200자입니다."
private const val PRIORITY_MESSAGE = "우선순위는 0(긴급)~3(낮음)입니다."
private const val TAGS_MESSAGE = "태그는 20개까지 붙일 수 있습니다."

class CreateIssueRequest(
	title: String?,
	val description: String? = null,
	val stateId: UUID? = null,
	@field:Min(0, message = PRIORITY_MESSAGE)
	@field:Max(3, message = PRIORITY_MESSAGE)
	val priority: Int? = null,
	val dueDate: LocalDate? = null,
	@field:Size(max = 20, message = TAGS_MESSAGE)
	val tags: List<String?>? = null,
) {
	@field:NotBlank(message = TITLE_MESSAGE)
	@field:Size(max = 200, message = TITLE_MESSAGE)
	val title: String? = title?.trim()
}

/** 보내지 않은 필드는 null 입니다. [dueDate] 만 `null` 을 보내 지울 수 있어 Optional 로 구분합니다. */
class UpdateIssueRequest(
	@field:NotNull(message = "version 이 필요합니다.")
	val version: Int?,
	title: String? = null,
	val description: String? = null,
	val stateId: UUID? = null,
	@field:Min(0, message = PRIORITY_MESSAGE)
	@field:Max(3, message = PRIORITY_MESSAGE)
	val priority: Int? = null,
	val dueDate: Optional<LocalDate>? = null,
	@field:Size(max = 20, message = TAGS_MESSAGE)
	val tags: List<String?>? = null,
) {
	@field:Size(min = 1, max = 200, message = TITLE_MESSAGE)
	val title: String? = title?.trim()
}

data class IssueResponse(
	val id: UUID,
	val key: String,
	val projectId: UUID,
	val number: Int,
	val title: String,
	val description: String,
	val state: StateResponse,
	val priority: Int,
	val dueDate: LocalDate?,
	val tags: List<String>,
	val createdAt: Instant,
	val updatedAt: Instant,
	val version: Int,
)

@RestController
@RequestMapping("/api/v1")
class IssueController(private val issues: IssueService) {

	@PostMapping("/projects/{projectId}/issues")
	@ResponseStatus(HttpStatus.CREATED)
	fun create(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable projectId: UUID,
		@Valid @RequestBody body: CreateIssueRequest,
	) = issues.create(jwt.userId, projectId, body)

	@GetMapping("/issues/{idOrKey}")
	fun get(@AuthenticationPrincipal jwt: Jwt, @PathVariable idOrKey: String) = issues.get(jwt.userId, idOrKey)

	@PatchMapping("/issues/{idOrKey}")
	fun update(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable idOrKey: String,
		@Valid @RequestBody body: UpdateIssueRequest,
	) = issues.update(jwt.userId, idOrKey, body)

	@DeleteMapping("/issues/{idOrKey}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	fun delete(@AuthenticationPrincipal jwt: Jwt, @PathVariable idOrKey: String) =
		issues.delete(jwt.userId, idOrKey)
}
