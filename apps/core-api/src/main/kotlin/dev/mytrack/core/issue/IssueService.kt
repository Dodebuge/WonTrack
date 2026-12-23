package dev.mytrack.core.issue

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.common.checkVersion
import dev.mytrack.core.project.Project
import dev.mytrack.core.project.ProjectRepository
import dev.mytrack.core.project.ProjectState
import dev.mytrack.core.project.StateResponse
import dev.mytrack.core.project.projectNotFound
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.util.UUID

private const val DEFAULT_PRIORITY = 2
private const val MAX_TAG_LENGTH = 50
private val ISSUE_KEY = Regex("([A-Z][A-Z0-9]{1,7})-([1-9][0-9]*)")
private val ISSUE_ID = Regex("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")

@Service
class IssueService(
	private val issues: IssueRepository,
	private val projects: ProjectRepository,
	private val tags: TagRepository,
	private val clock: Clock,
) {

	@Transactional
	fun create(ownerId: UUID, projectId: UUID, request: CreateIssueRequest): IssueResponse {
		val project = projects.findByIdAndOwnerId(projectId, ownerId) ?: throw projectNotFound()
		val state = request.stateId?.let(project::requireState) ?: project.states.first()
		val issueTags = findOrCreateTags(ownerId, request.tags.orEmpty())
		// 번호 발급은 프로젝트 행을 잠그므로 되도록 늦게 합니다.
		val number = projects.takeNextNumber(projectId) ?: throw projectNotFound()
		val issue = Issue(
			project = project,
			number = number,
			title = checkNotNull(request.title),
			description = request.description.orEmpty(),
			state = state,
			priority = request.priority ?: DEFAULT_PRIORITY,
			dueDate = request.dueDate,
			createdAt = clock.instant(),
		)
		issue.tags += issueTags
		return issues.saveAndFlush(issue).toResponse()
	}

	@Transactional(readOnly = true)
	fun get(ownerId: UUID, idOrKey: String): IssueResponse = find(ownerId, idOrKey).toResponse()

	@Transactional
	fun update(ownerId: UUID, idOrKey: String, request: UpdateIssueRequest): IssueResponse {
		val issue = find(ownerId, idOrKey)
		checkVersion(request.version, issue.version)
		val now = clock.instant()
		// 태그 조회가 중간 상태를 저장하지 않도록 먼저 처리합니다.
		request.tags?.let { names ->
			val newTags = findOrCreateTags(ownerId, names)
			issue.tags.retainAll(newTags)
			issue.tags.addAll(newTags)
		}
		request.title?.let { issue.title = it }
		request.description?.let { issue.description = it }
		request.stateId?.let { issue.moveTo(issue.project.requireState(it), now) }
		request.priority?.let { issue.priority = it }
		request.dueDate?.let { issue.dueDate = it.orElse(null) }
		issue.updatedAt = now
		return issues.saveAndFlush(issue).toResponse()
	}

	@Transactional
	fun delete(ownerId: UUID, idOrKey: String) = issues.delete(find(ownerId, idOrKey))

	private fun find(ownerId: UUID, idOrKey: String): Issue {
		val issue = if (ISSUE_ID.matches(idOrKey)) {
			issues.findOwned(ownerId, UUID.fromString(idOrKey))
		} else {
			ISSUE_KEY.matchEntire(idOrKey)?.destructured?.let { (projectKey, number) ->
				number.toIntOrNull()?.let { issues.findOwned(ownerId, projectKey, it) }
			}
		}
		return issue ?: throw ApiException(HttpStatus.NOT_FOUND, "이슈를 찾을 수 없습니다.")
	}

	private fun findOrCreateTags(ownerId: UUID, names: List<String?>): Set<Tag> {
		val trimmed = names.map { it?.trim().orEmpty() }
		if (trimmed.any { it.isEmpty() || it.length > MAX_TAG_LENGTH }) {
			throw ApiException(HttpStatus.BAD_REQUEST, "태그 이름은 1~${MAX_TAG_LENGTH}자입니다.")
		}
		// 항상 같은 순서로 만들어, 같은 새 태그를 쓰는 요청끼리 교착에 빠지지 않게 합니다.
		return trimmed.distinctBy { it.lowercase() }.sortedBy { it.lowercase() }.mapTo(mutableSetOf()) { name ->
			tags.findByName(ownerId, name) ?: run {
				tags.insertIfAbsent(ownerId, name)
				checkNotNull(tags.findByName(ownerId, name))
			}
		}
	}

	private fun Issue.toResponse() = IssueResponse(
		id = checkNotNull(id),
		key = "${project.key}-$number",
		projectId = checkNotNull(project.id),
		number = number,
		title = title,
		description = description,
		state = StateResponse(state),
		priority = priority,
		dueDate = dueDate,
		tags = tags.map { it.name }.sorted(),
		createdAt = createdAt,
		updatedAt = updatedAt,
		version = version,
	)
}

private fun Project.requireState(id: UUID): ProjectState =
	states.find { it.id == id } ?: throw ApiException(HttpStatus.BAD_REQUEST, "이 프로젝트에 없는 상태입니다.")
