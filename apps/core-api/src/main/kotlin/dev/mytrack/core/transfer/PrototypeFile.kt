package dev.mytrack.core.transfer

import java.time.Instant
import java.time.LocalDate

/**
 * 시험판의 데이터 형식.
 *
 * [가정] 실제 파일을 확인하지 못해 docs/API.md 에 적은 대로 추정했습니다. 다르면 이 파일만 고치면 됩니다.
 */
data class PrototypeFile(val projects: List<PrototypeProject>, val issues: List<PrototypeIssue>)

data class PrototypeProject(
	val id: String,
	val key: String,
	val name: String,
	val color: String? = null,
	val description: String? = null,
	val archived: Boolean? = null,
)

data class PrototypeIssue(
	val id: String,
	val projectId: String,
	val number: Int,
	val title: String,
	val state: String,
	val description: String? = null,
	val priority: Int? = null,
	val dueDate: LocalDate? = null,
	val tags: List<String>? = null,
	val createdAt: Instant? = null,
	val updatedAt: Instant? = null,
	val resolvedAt: Instant? = null,
)

private const val DEFAULT_COLOR = "#0B4F8A"
private const val DEFAULT_PRIORITY = 2
private val STATE_NAMES = mapOf("todo" to "할 일", "doing" to "진행 중", "done" to "완료")
private val STATES = listOf(
	ExportState("할 일", isResolved = false),
	ExportState("진행 중", isResolved = false),
	ExportState("완료", isResolved = true),
)

/** 없는 시각은 [now] 로 채웁니다. 모르는 상태나 프로젝트는 [InvalidImport] 입니다. */
fun PrototypeFile.toExportFile(now: Instant): ExportFile {
	val issuesByProject = issues.groupBy { it.projectId }
	(issuesByProject.keys - projects.map { it.id }.toSet()).firstOrNull()?.let {
		throw InvalidImport("이슈의 projectId \"$it\" 에 맞는 프로젝트가 없습니다.")
	}
	return ExportFile(
		format = EXPORT_FORMAT,
		version = EXPORT_VERSION,
		exportedAt = now,
		tags = emptyList(),
		projects = projects.map { project ->
			val projectIssues = issuesByProject[project.id].orEmpty().map { it.toExportIssue(now) }
			ExportProject(
				key = project.key,
				name = project.name,
				description = project.description,
				color = project.color ?: DEFAULT_COLOR,
				nextNumber = 1,
				archivedAt = now.takeIf { project.archived == true },
				createdAt = projectIssues.minOfOrNull { it.createdAt } ?: now,
				updatedAt = now,
				states = STATES,
				issues = projectIssues,
			)
		},
	)
}

private fun PrototypeIssue.toExportIssue(now: Instant): ExportIssue {
	val created = createdAt ?: now
	return ExportIssue(
		number = number,
		title = title,
		description = description.orEmpty(),
		state = STATE_NAMES[state] ?: throw InvalidImport("이슈 \"$title\" 의 상태 \"$state\" 를 알 수 없습니다."),
		priority = priority ?: DEFAULT_PRIORITY,
		dueDate = dueDate,
		tags = tags.orEmpty(),
		resolvedAt = resolvedAt,
		createdAt = created,
		updatedAt = updatedAt ?: created,
	)
}
