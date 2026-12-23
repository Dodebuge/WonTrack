package dev.mytrack.core.project

import dev.mytrack.core.common.IDEMPOTENCY_KEY
import dev.mytrack.core.common.Idempotency
import dev.mytrack.core.user.userId
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern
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
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.util.Optional
import java.util.UUID

internal const val KEY_PATTERN = "^[A-Z][A-Z0-9]{1,7}$"
internal const val KEY_MESSAGE = "키는 영문 대문자로 시작하는 대문자와 숫자 2~8자입니다."
internal const val COLOR_PATTERN = "^#[0-9A-Fa-f]{6}$"
internal const val COLOR_MESSAGE = "색은 #0B4F8A 형식입니다."
internal const val NAME_MESSAGE = "이름은 1~100자입니다."

class CreateProjectRequest(
	@field:NotNull(message = KEY_MESSAGE)
	@field:Pattern(regexp = KEY_PATTERN, message = KEY_MESSAGE)
	val key: String?,
	name: String?,
	@field:NotNull(message = COLOR_MESSAGE)
	@field:Pattern(regexp = COLOR_PATTERN, message = COLOR_MESSAGE)
	val color: String?,
	val description: String? = null,
) {
	@field:NotBlank(message = NAME_MESSAGE)
	@field:Size(max = 100, message = NAME_MESSAGE)
	val name: String? = name?.trim()
}

/** 보내지 않은 필드는 null 입니다. [description] 만 `null` 을 보내 지울 수 있어 Optional 로 구분합니다. */
class UpdateProjectRequest(
	@field:NotNull(message = "version 이 필요합니다.")
	val version: Int?,
	@field:Pattern(regexp = KEY_PATTERN, message = KEY_MESSAGE)
	val key: String? = null,
	name: String? = null,
	@field:Pattern(regexp = COLOR_PATTERN, message = COLOR_MESSAGE)
	val color: String? = null,
	val description: Optional<String>? = null,
) {
	@field:Size(min = 1, max = 100, message = NAME_MESSAGE)
	val name: String? = name?.trim()
}

data class StateResponse(val id: UUID, val name: String, val isResolved: Boolean) {
	constructor(state: ProjectState) : this(checkNotNull(state.id), state.name, state.isResolved)
}

data class ProjectResponse(
	val id: UUID,
	val key: String,
	val name: String,
	val description: String?,
	val color: String,
	val archivedAt: Instant?,
	val issueCount: Long,
	val openIssueCount: Long,
	val states: List<StateResponse>,
	val createdAt: Instant,
	val updatedAt: Instant,
	val version: Int,
)

data class ProjectListResponse(val items: List<ProjectResponse>)

@RestController
@RequestMapping("/api/v1/projects")
class ProjectController(private val projects: ProjectService, private val idempotency: Idempotency) {

	@GetMapping
	fun list(
		@AuthenticationPrincipal jwt: Jwt,
		@RequestParam(defaultValue = "false") archived: Boolean,
	) = ProjectListResponse(projects.list(jwt.userId, archived))

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	fun create(
		@AuthenticationPrincipal jwt: Jwt,
		@RequestHeader(IDEMPOTENCY_KEY, required = false) key: String?,
		@Valid @RequestBody body: CreateProjectRequest,
	): ProjectResponse =
		idempotency.once(jwt.userId, key, "POST /projects", body, ProjectResponse::class.java) {
			projects.create(jwt.userId, body)
		}

	@GetMapping("/{id}")
	fun get(@AuthenticationPrincipal jwt: Jwt, @PathVariable id: UUID) = projects.get(jwt.userId, id)

	@PatchMapping("/{id}")
	fun update(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable id: UUID,
		@Valid @RequestBody body: UpdateProjectRequest,
	) = projects.update(jwt.userId, id, body)

	@PostMapping("/{id}/archive")
	fun archive(@AuthenticationPrincipal jwt: Jwt, @PathVariable id: UUID) =
		projects.setArchived(jwt.userId, id, true)

	@PostMapping("/{id}/unarchive")
	fun unarchive(@AuthenticationPrincipal jwt: Jwt, @PathVariable id: UUID) =
		projects.setArchived(jwt.userId, id, false)

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	fun delete(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable id: UUID,
		@RequestParam(defaultValue = "false") confirm: Boolean,
	) = projects.delete(jwt.userId, id, confirm)
}
