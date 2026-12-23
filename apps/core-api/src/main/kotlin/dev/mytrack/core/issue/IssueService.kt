package dev.mytrack.core.issue

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.common.checkVersion
import dev.mytrack.core.event.Outbox
import dev.mytrack.core.project.Project
import dev.mytrack.core.project.ProjectRepository
import dev.mytrack.core.project.ProjectState
import dev.mytrack.core.project.StateResponse
import dev.mytrack.core.project.projectNotFound
import dev.mytrack.core.user.UserCalendar
import dev.mytrack.core.user.endOfWeek
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.util.UUID

private const val DEFAULT_PRIORITY = 2
private const val MAX_TITLE_LENGTH = 200
private const val MAX_TAGS = 20
private val ISSUE_KEY = Regex("([A-Z][A-Z0-9]{1,7})-([1-9][0-9]*)")
private val ISSUE_ID = Regex("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")

/**
 * 잠금 순서는 언제나 태그 → 프로젝트 → 이슈입니다.
 * 조회는 저장하지 않은 변경을 먼저 DB 로 내보내 version 을 한 번 더 올리므로, 필요한 값을 모두 구한 뒤에 엔티티를 바꿉니다.
 */
@Service
class IssueService(
	private val issues: IssueRepository,
	private val issueSearch: IssueSearch,
	private val projects: ProjectRepository,
	private val tags: TagService,
	private val calendar: UserCalendar,
	private val outbox: Outbox,
	private val clock: Clock,
) {

	@Transactional(readOnly = true)
	fun search(ownerId: UUID, query: IssueQuery): IssueListResponse {
		val page = issueSearch.search(ownerId, query, calendar.today(ownerId))
		return IssueListResponse(page.items.map(::IssueResponse), page.nextCursor)
	}

	@Transactional(readOnly = true)
	fun today(ownerId: UUID): TodayResponse {
		val today = calendar.today(ownerId)
		val (noDue, withDue) = issues.findForToday(ownerId, today.endOfWeek()).partition { it.dueDate == null }
		val byDay = withDue.groupBy({ checkNotNull(it.dueDate).compareTo(today).coerceIn(-1, 1) }, { IssueResponse(it) })
		return TodayResponse(
			overdue = byDay[-1].orEmpty(),
			dueToday = byDay[0].orEmpty(),
			dueThisWeek = byDay[1].orEmpty(),
			urgentNoDue = noDue.map(::IssueResponse),
		)
	}

	@Transactional
	fun create(ownerId: UUID, projectId: UUID, request: CreateIssueRequest): IssueResponse {
		val project = projects.findByIdAndOwnerId(projectId, ownerId) ?: throw projectNotFound()
		val state = request.stateId?.let(project::requireState) ?: project.states.first()
		val issueTags = tags.findOrCreate(ownerId, request.tags.orEmpty())
		// 번호 발급은 프로젝트 행을 잠그므로 되도록 늦게 합니다.
		val number = projects.takeNextNumber(projectId) ?: throw projectNotFound()
		val issue = Issue(
			project = project,
			number = number,
			title = checkNotNull(request.title),
			description = request.description.orEmpty(),
			state = state,
			boardRank = rankAtEnd(state),
			priority = request.priority ?: DEFAULT_PRIORITY,
			dueDate = request.dueDate,
			createdAt = clock.instant(),
		)
		issue.tags += issueTags
		val response = IssueResponse(issues.saveAndFlush(issue))
		outbox.record(ownerId, "issue.created", "issue" to response)
		return response
	}

	@Transactional
	fun quickAdd(ownerId: UUID, projectId: UUID, text: String): IssueResponse {
		val parsed = parseQuickAdd(text, calendar.today(ownerId))
		if (parsed.title.isEmpty() || parsed.title.length > MAX_TITLE_LENGTH) {
			throw ApiException(HttpStatus.BAD_REQUEST, "제목은 1~${MAX_TITLE_LENGTH}자입니다.")
		}
		requireTagCount(parsed.tags.size)
		return create(
			ownerId, projectId,
			CreateIssueRequest(
				title = parsed.title,
				priority = parsed.priority,
				dueDate = parsed.dueDate,
				tags = parsed.tags,
			),
		)
	}

	@Transactional(readOnly = true)
	fun get(ownerId: UUID, idOrKey: String): IssueResponse = IssueResponse(find(ownerId, idOrKey))

	@Transactional
	fun update(ownerId: UUID, idOrKey: String, request: UpdateIssueRequest): IssueResponse {
		val issue = find(ownerId, idOrKey)
		checkVersion(request.version, issue.version)
		val newTags = request.tags?.let { tags.findOrCreate(ownerId, it) }
		val newState = request.stateId?.let(issue.project::requireState)?.takeIf { it.id != issue.state.id }
		val newRank = newState?.let {
			lock(issue.project)
			rankAtEnd(it)
		}

		val before = Before(issue)
		val now = clock.instant()
		if (newState != null && newRank != null) issue.moveTo(newState, newRank, now)
		newTags?.let {
			issue.tags.retainAll(it)
			issue.tags.addAll(it)
		}
		request.title?.let { issue.title = it }
		request.description?.let { issue.description = it }
		request.priority?.let { issue.priority = it }
		request.dueDate?.let { issue.dueDate = it.orElse(null) }
		issue.updatedAt = now
		issues.flush()
		return recordChanges(ownerId, issue, before)
	}

	@Transactional
	fun move(ownerId: UUID, idOrKey: String, request: MoveIssueRequest): IssueResponse {
		val issue = find(ownerId, idOrKey)
		checkVersion(request.version, issue.version)
		val state = issue.project.requireState(checkNotNull(request.stateId))
		val stateId = checkNotNull(state.id)
		val anchorId = request.afterIssueId ?: request.beforeIssueId
		if (anchorId == issue.id) throw ApiException(HttpStatus.BAD_REQUEST, "자기 자신을 기준으로 옮길 수 없습니다.")

		lock(issue.project)
		val rank = if (anchorId == null) {
			rankAtEnd(state)
		} else {
			val anchor = issues.findRank(anchorId, stateId)
				?: throw ApiException(HttpStatus.CONFLICT, "기준 이슈가 그 칸에 없습니다. 보드를 다시 불러와 주세요.")
			if (request.afterIssueId != null) {
				issues.findRankAfter(stateId, anchor)?.let { BoardRank.between(anchor, it) } ?: BoardRank.after(anchor)
			} else {
				issues.findRankBefore(stateId, anchor)?.let { BoardRank.between(it, anchor) } ?: BoardRank.before(anchor)
			}
		}

		val before = Before(issue)
		val now = clock.instant()
		issue.moveTo(state, rank, now)
		issue.updatedAt = now
		issues.flush()
		return recordChanges(ownerId, issue, before)
	}

	@Transactional
	fun updateAll(ownerId: UUID, ids: List<UUID>, changes: BulkChanges): List<IssueResponse> {
		if (changes.stateId == null && changes.priority == null && changes.addTags == null && changes.removeTags == null) {
			throw ApiException(HttpStatus.BAD_REQUEST, "바꿀 값이 없습니다.")
		}
		val byId = issues.findAllOwned(ownerId, ids).associateBy { it.id }
		if (byId.size != ids.size) throw issueNotFound()
		val targets = ids.map { byId.getValue(it) }

		val added = tags.findOrCreate(ownerId, changes.addTags.orEmpty())
		val removed = tags.findExisting(ownerId, changes.removeTags.orEmpty())
		// 상태는 한 프로젝트의 것이므로 다른 프로젝트의 이슈가 섞여 있으면 여기서 거절됩니다.
		val newState = changes.stateId?.let { id -> targets.map { it.project.requireState(id) }.first() }
		var rank: String? = null
		if (newState != null) {
			lock(newState.project)
			rank = issues.findLastRank(checkNotNull(newState.id))
		}

		val before = targets.map(::Before)
		val now = clock.instant()
		for (issue in targets) {
			if (newState != null && issue.state.id != newState.id) {
				rank = BoardRank.after(rank)
				issue.moveTo(newState, rank, now)
			}
			changes.priority?.let { issue.priority = it }
			issue.tags.removeAll(removed)
			issue.tags.addAll(added)
			requireTagCount(issue.tags.size)
			issue.updatedAt = now
		}
		issues.flush()
		return targets.zip(before) { issue, old -> recordChanges(ownerId, issue, old) }
	}

	@Transactional
	fun delete(ownerId: UUID, idOrKey: String) {
		val issue = find(ownerId, idOrKey)
		issues.delete(issue)
		issues.flush()
		outbox.record(ownerId, "issue.deleted", "issueId" to issue.id, "projectId" to issue.project.id)
	}

	/** version 이 맞도록 저장(flush)한 뒤에 불러야 합니다. */
	private fun recordChanges(ownerId: UUID, issue: Issue, before: Before): IssueResponse {
		val response = IssueResponse(issue)
		if (before.state.id != issue.state.id) {
			outbox.record(
				ownerId, "issue.state_changed",
				"issueId" to response.id,
				"projectId" to response.projectId,
				"from" to StateResponse(before.state),
				"to" to response.state,
				"resolvedAt" to response.resolvedAt,
			)
		}
		val changed = before.changedFields(issue)
		if (changed.isNotEmpty()) {
			outbox.record(ownerId, "issue.updated", "issue" to response, "changedFields" to changed)
		}
		return response
	}

	private fun find(ownerId: UUID, idOrKey: String): Issue {
		val issue = if (ISSUE_ID.matches(idOrKey)) {
			issues.findOwned(ownerId, UUID.fromString(idOrKey))
		} else {
			ISSUE_KEY.matchEntire(idOrKey)?.destructured?.let { (projectKey, number) ->
				number.toIntOrNull()?.let { issues.findOwned(ownerId, projectKey, it) }
			}
		}
		return issue ?: throw issueNotFound()
	}

	private fun lock(project: Project) {
		projects.lock(checkNotNull(project.id)) ?: throw projectNotFound()
	}

	private fun rankAtEnd(state: ProjectState) = BoardRank.after(issues.findLastRank(checkNotNull(state.id)))

	private fun requireTagCount(count: Int) {
		if (count > MAX_TAGS) throw ApiException(HttpStatus.BAD_REQUEST, "태그는 ${MAX_TAGS}개까지 붙일 수 있습니다.")
	}

	private fun issueNotFound() = ApiException(HttpStatus.NOT_FOUND, "이슈를 찾을 수 없습니다.")
}

/** 이벤트에 적을 변경 전 값. */
private class Before(issue: Issue) {
	val state = issue.state
	private val fields = fieldsOf(issue)

	fun changedFields(issue: Issue): List<String> {
		val now = fieldsOf(issue)
		return fields.keys.filter { fields[it] != now[it] }
	}

	private fun fieldsOf(issue: Issue) = mapOf(
		"title" to issue.title,
		"description" to issue.description,
		"priority" to issue.priority,
		"dueDate" to issue.dueDate,
		"tags" to issue.tags.map { it.id }.toSet(),
	)
}

private fun Project.requireState(id: UUID): ProjectState =
	states.find { it.id == id } ?: throw ApiException(HttpStatus.BAD_REQUEST, "이 프로젝트에 없는 상태입니다.")
