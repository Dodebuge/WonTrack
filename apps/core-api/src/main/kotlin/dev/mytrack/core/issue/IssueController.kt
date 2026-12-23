package dev.mytrack.core.issue

import dev.mytrack.core.common.IDEMPOTENCY_KEY
import dev.mytrack.core.common.Idempotency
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
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.time.LocalDate
import java.util.Optional
import java.util.UUID

internal const val TITLE_MESSAGE = "제목은 1~200자입니다."
internal const val PRIORITY_MESSAGE = "우선순위는 0(긴급)~3(낮음)입니다."
internal const val TAGS_MESSAGE = "태그는 20개까지 붙일 수 있습니다."
private const val IDS_MESSAGE = "ids 는 1~100개입니다."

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

class QuickAddRequest(
	@field:NotNull(message = "projectId 가 필요합니다.")
	val projectId: UUID?,
	@field:NotBlank(message = "내용을 입력해 주세요.")
	@field:Size(max = 1000, message = "내용은 1000자까지입니다.")
	val text: String?,
)

class MoveIssueRequest(
	@field:NotNull(message = "version 이 필요합니다.")
	val version: Int?,
	@field:NotNull(message = "stateId 가 필요합니다.")
	val stateId: UUID?,
	val afterIssueId: UUID? = null,
	val beforeIssueId: UUID? = null,
)

class BulkUpdateRequest(
	@field:NotNull(message = IDS_MESSAGE)
	@field:Size(min = 1, max = 100, message = IDS_MESSAGE)
	val ids: List<UUID>?,
	@field:NotNull(message = "set 이 필요합니다.")
	@field:Valid
	val set: BulkChanges?,
)

class BulkChanges(
	val stateId: UUID? = null,
	@field:Min(0, message = PRIORITY_MESSAGE)
	@field:Max(3, message = PRIORITY_MESSAGE)
	val priority: Int? = null,
	@field:Size(max = 20, message = TAGS_MESSAGE)
	val addTags: List<String?>? = null,
	@field:Size(max = 20, message = TAGS_MESSAGE)
	val removeTags: List<String?>? = null,
)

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
	val resolvedAt: Instant?,
	val createdAt: Instant,
	val updatedAt: Instant,
	val version: Int,
) {
	constructor(issue: Issue) : this(
		id = checkNotNull(issue.id),
		key = "${issue.project.key}-${issue.number}",
		projectId = checkNotNull(issue.project.id),
		number = issue.number,
		title = issue.title,
		description = issue.description,
		state = StateResponse(issue.state),
		priority = issue.priority,
		dueDate = issue.dueDate,
		tags = issue.tags.map { it.name }.sorted(),
		resolvedAt = issue.resolvedAt,
		createdAt = issue.createdAt,
		updatedAt = issue.updatedAt,
		version = issue.version,
	)
}

data class IssueListResponse(val items: List<IssueResponse>, val nextCursor: String?)

data class IssueItemsResponse(val items: List<IssueResponse>)

data class TodayResponse(
	val overdue: List<IssueResponse>,
	val dueToday: List<IssueResponse>,
	val dueThisWeek: List<IssueResponse>,
	val urgentNoDue: List<IssueResponse>,
)

@RestController
@RequestMapping("/api/v1")
class IssueController(private val issues: IssueService, private val idempotency: Idempotency) {

	@GetMapping("/issues")
	fun search(@AuthenticationPrincipal jwt: Jwt, @Valid query: IssueQuery) = issues.search(jwt.userId, query)

	@GetMapping("/today")
	fun today(@AuthenticationPrincipal jwt: Jwt) = issues.today(jwt.userId)

	@PostMapping("/projects/{projectId}/issues")
	@ResponseStatus(HttpStatus.CREATED)
	fun create(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable projectId: UUID,
		@RequestHeader(IDEMPOTENCY_KEY, required = false) key: String?,
		@Valid @RequestBody body: CreateIssueRequest,
	): IssueResponse =
		idempotency.once(jwt.userId, key, "POST /projects/$projectId/issues", body, IssueResponse::class.java) {
			issues.create(jwt.userId, projectId, body)
		}

	@PostMapping("/issues/quick")
	@ResponseStatus(HttpStatus.CREATED)
	fun quickAdd(
		@AuthenticationPrincipal jwt: Jwt,
		@RequestHeader(IDEMPOTENCY_KEY, required = false) key: String?,
		@Valid @RequestBody body: QuickAddRequest,
	): IssueResponse =
		idempotency.once(jwt.userId, key, "POST /issues/quick", body, IssueResponse::class.java) {
			issues.quickAdd(jwt.userId, checkNotNull(body.projectId), checkNotNull(body.text))
		}

	@PostMapping("/issues/bulk")
	fun updateAll(@AuthenticationPrincipal jwt: Jwt, @Valid @RequestBody body: BulkUpdateRequest) =
		IssueItemsResponse(issues.updateAll(jwt.userId, checkNotNull(body.ids).distinct(), checkNotNull(body.set)))

	@PostMapping("/issues/{idOrKey}/move")
	fun move(
		@AuthenticationPrincipal jwt: Jwt,
		@PathVariable idOrKey: String,
		@Valid @RequestBody body: MoveIssueRequest,
	) = issues.move(jwt.userId, idOrKey, body)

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
