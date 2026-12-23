package dev.mytrack.core.project

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.common.checkVersion
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.util.UUID

@Service
class ProjectService(private val projects: ProjectRepository, private val clock: Clock) {

	@Transactional(readOnly = true)
	fun list(ownerId: UUID, archived: Boolean): List<ProjectResponse> {
		val openCounts = projects.countOpenIssuesByProject(ownerId).associate { it.projectId to it.total }
		return projects.findAllWithStates(ownerId, archived).map { it.toResponse(openCounts[it.id] ?: 0) }
	}

	@Transactional(readOnly = true)
	fun get(ownerId: UUID, id: UUID): ProjectResponse = find(ownerId, id).toResponse()

	@Transactional
	fun create(ownerId: UUID, request: CreateProjectRequest): ProjectResponse {
		val project = Project(
			ownerId = ownerId,
			key = checkNotNull(request.key),
			name = checkNotNull(request.name),
			description = request.description,
			color = checkNotNull(request.color),
			createdAt = clock.instant(),
		)
		project.addState("할 일", isResolved = false)
		project.addState("진행 중", isResolved = false)
		project.addState("완료", isResolved = true)
		return saveWithUniqueKey(project).toResponse(openIssueCount = 0)
	}

	@Transactional
	fun update(ownerId: UUID, id: UUID, request: UpdateProjectRequest): ProjectResponse {
		val project = find(ownerId, id)
		checkVersion(request.version, project.version)
		request.key?.let { project.key = it }
		request.name?.let { project.name = it }
		request.color?.let { project.color = it }
		request.description?.let { project.description = it.orElse(null) }
		project.updatedAt = clock.instant()
		return saveWithUniqueKey(project).toResponse()
	}

	@Transactional
	fun setArchived(ownerId: UUID, id: UUID, archived: Boolean): ProjectResponse {
		val project = find(ownerId, id)
		if ((project.archivedAt != null) != archived) {
			val now = clock.instant()
			project.archivedAt = if (archived) now else null
			project.updatedAt = now
			projects.flush()
		}
		return project.toResponse()
	}

	@Transactional
	fun delete(ownerId: UUID, id: UUID, confirm: Boolean) {
		projects.findForUpdate(id, ownerId) ?: throw projectNotFound()
		val issueCount = projects.countIssues(id)
		if (issueCount > 0 && !confirm) {
			throw ApiException(HttpStatus.CONFLICT, "이슈 ${issueCount}개가 함께 삭제됩니다. confirm=true 로 다시 요청해 주세요.")
		}
		projects.deleteWithIssues(id)
	}

	private fun find(ownerId: UUID, id: UUID) =
		projects.findByIdAndOwnerId(id, ownerId) ?: throw projectNotFound()

	private fun saveWithUniqueKey(project: Project): Project = try {
		projects.saveAndFlush(project)
	} catch (e: DataIntegrityViolationException) {
		if (e.mostSpecificCause.message?.contains("projects_owner_id_key_key") != true) throw e
		throw ApiException(HttpStatus.CONFLICT, "이미 쓰고 있는 프로젝트 키입니다.")
	}

	private fun Project.toResponse(openIssueCount: Long = projects.countOpenIssues(checkNotNull(id))) =
		ProjectResponse(
			id = checkNotNull(id),
			key = key,
			name = name,
			description = description,
			color = color,
			archivedAt = archivedAt,
			openIssueCount = openIssueCount,
			states = states.map(::StateResponse),
			createdAt = createdAt,
			updatedAt = updatedAt,
			version = version,
		)
}

fun projectNotFound() = ApiException(HttpStatus.NOT_FOUND, "프로젝트를 찾을 수 없습니다.")
