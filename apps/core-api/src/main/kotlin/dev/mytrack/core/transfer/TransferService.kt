package dev.mytrack.core.transfer

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.common.FieldProblem
import dev.mytrack.core.event.Outbox
import dev.mytrack.core.issue.BoardRank
import dev.mytrack.core.issue.Issue
import dev.mytrack.core.issue.IssueRepository
import dev.mytrack.core.issue.IssueResponse
import dev.mytrack.core.issue.Tag
import dev.mytrack.core.issue.TagRepository
import dev.mytrack.core.issue.TagService
import dev.mytrack.core.project.Project
import dev.mytrack.core.project.ProjectEventData
import dev.mytrack.core.project.ProjectRepository
import jakarta.validation.Validator
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.core.JacksonException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.util.UUID

private const val MAX_ERRORS = 20

/** 파일 내용이 잘못됨. 400 으로 돌려줍니다. */
class InvalidImport(message: String) : RuntimeException(message)

@Service
class TransferService(
	private val projects: ProjectRepository,
	private val issues: IssueRepository,
	private val tags: TagRepository,
	private val tagService: TagService,
	private val outbox: Outbox,
	private val validator: Validator,
	private val json: JsonMapper,
	private val clock: Clock,
) {

	@Transactional(readOnly = true)
	fun export(ownerId: UUID): ExportFile {
		val issuesByProject = issues.findAllWithTags(ownerId).groupBy { it.project.id }
		val allProjects = listOf(false, true).flatMap { projects.findAllWithStates(ownerId, archived = it) }
		return ExportFile(
			format = EXPORT_FORMAT,
			version = EXPORT_VERSION,
			exportedAt = clock.instant(),
			tags = tags.findAllWithCount(ownerId).map { ExportTag(it.tag.name, it.tag.color) },
			projects = allProjects.sortedBy { it.createdAt }.map { project ->
				ExportProject(
					key = project.key,
					name = project.name,
					description = project.description,
					color = project.color,
					nextNumber = projects.findNextNumber(checkNotNull(project.id)),
					archivedAt = project.archivedAt,
					createdAt = project.createdAt,
					updatedAt = project.updatedAt,
					states = project.states.map { ExportState(it.name, it.isResolved) },
					issues = issuesByProject[project.id].orEmpty().map { it.toExport() },
				)
			},
		)
	}

	@Transactional
	fun import(ownerId: UUID, body: JsonNode): ImportResponse {
		val file = try {
			parse(body).also(::validate)
		} catch (e: InvalidImport) {
			throw ApiException(HttpStatus.BAD_REQUEST, checkNotNull(e.message))
		}
		val usedKeys = projects.findUsedKeys(ownerId, file.projects.map { it.key })
		if (usedKeys.isNotEmpty()) {
			throw ApiException(HttpStatus.CONFLICT, "이미 있는 프로젝트 키입니다: ${usedKeys.joinToString()}")
		}

		// 태그를 먼저 만들어야 이슈를 저장하는 중에 조회가 끼어들지 않습니다.
		val tagsByName = importTags(ownerId, file)
		for (source in file.projects) importProject(ownerId, source, tagsByName)
		return ImportResponse(
			projects = file.projects.size,
			issues = file.projects.sumOf { it.issues.size },
			tags = tagsByName.values.distinct().size,
		)
	}

	private fun parse(body: JsonNode): ExportFile = try {
		when {
			body.path("format").asString("") == EXPORT_FORMAT -> {
				if (body.path("version").asInt(0) != EXPORT_VERSION) throw InvalidImport("지원하지 않는 파일 버전입니다.")
				json.treeToValue(body, ExportFile::class.java)
			}
			body.has("issues") && !body.has("format") ->
				json.treeToValue(body, PrototypeFile::class.java).toExportFile(clock.instant())
			else -> throw InvalidImport("MyTrack 내보내기 파일이 아닙니다.")
		}
	} catch (e: JacksonException) {
		val path = e.path.joinToString(".") { it.propertyName ?: it.index.toString() }
		throw InvalidImport("파일 형식이 올바르지 않습니다: $path")
	}

	private fun validate(file: ExportFile) {
		val violations = validator.validate(file)
		if (violations.isNotEmpty()) {
			throw ApiException(HttpStatus.BAD_REQUEST, "파일에 올바르지 않은 값이 있습니다.").apply {
				body.setProperty(
					"errors",
					violations.map { FieldProblem(it.propertyPath.toString(), it.message) }.sortedBy { it.field }.take(MAX_ERRORS),
				)
			}
		}
		file.projects.map { it.key }.firstDuplicate()?.let { throw InvalidImport("프로젝트 키 $it 가 두 번 나옵니다.") }
		for (project in file.projects) {
			val states = project.states.map { it.name }
			states.firstDuplicate()?.let { throw InvalidImport("${project.key} 의 상태 \"$it\" 가 두 번 나옵니다.") }
			project.issues.map { it.number }.firstDuplicate()
				?.let { throw InvalidImport("이슈 번호 ${project.key}-$it 가 두 번 나옵니다.") }
			project.issues.find { it.state !in states }
				?.let { throw InvalidImport("${project.key}-${it.number} 의 상태 \"${it.state}\" 가 프로젝트에 없습니다.") }
		}
	}

	private fun importTags(ownerId: UUID, file: ExportFile): Map<String, Tag> {
		val names = file.tags.map { it.name } + file.projects.flatMap { it.issues }.flatMap { it.tags }
		val byName = names.distinct().sortedBy { it.trim().lowercase() }
			.associateWith { tagService.findOrCreate(ownerId, listOf(it)).single() }
		// 이미 색을 정한 태그는 그대로 둡니다.
		file.tags.forEach { source -> byName.getValue(source.name).let { it.color = it.color ?: source.color } }
		return byName
	}

	private fun importProject(ownerId: UUID, source: ExportProject, tagsByName: Map<String, Tag>) {
		val project = Project(ownerId, source.key, source.name.trim(), source.description, source.color, source.createdAt)
		project.archivedAt = source.archivedAt
		project.updatedAt = source.updatedAt
		source.states.forEach { project.addState(it.name, it.isResolved) }
		projects.saveAndFlush(project)
		projects.setNextNumber(
			checkNotNull(project.id),
			maxOf(source.nextNumber, (source.issues.maxOfOrNull { it.number } ?: 0) + 1),
		)

		val statesByName = project.states.associateBy { it.name }
		val lastRanks = mutableMapOf<String, String>()
		val imported = source.issues.map { item ->
			val state = statesByName.getValue(item.state)
			val rank = BoardRank.after(lastRanks[item.state]).also { lastRanks[item.state] = it }
			Issue(
				project = project,
				number = item.number,
				title = item.title.trim(),
				description = item.description,
				state = state,
				boardRank = rank,
				priority = item.priority,
				dueDate = item.dueDate,
				createdAt = item.createdAt,
				resolvedAt = (item.resolvedAt ?: item.updatedAt).takeIf { state.isResolved },
			).apply {
				updatedAt = item.updatedAt
				item.tags.mapTo(tags) { tagsByName.getValue(it) }
			}
		}
		issues.saveAllAndFlush(imported)

		outbox.record(ownerId, "project.created", "project" to ProjectEventData(project))
		imported.forEach { outbox.record(ownerId, "issue.created", "issue" to IssueResponse(it)) }
	}

	private fun Issue.toExport() = ExportIssue(
		number = number,
		title = title,
		description = description,
		state = state.name,
		priority = priority,
		dueDate = dueDate,
		tags = tags.map { it.name }.sorted(),
		resolvedAt = resolvedAt,
		createdAt = createdAt,
		updatedAt = updatedAt,
	)

	private fun <T> List<T>.firstDuplicate(): T? {
		val seen = mutableSetOf<T>()
		return firstOrNull { !seen.add(it) }
	}
}
