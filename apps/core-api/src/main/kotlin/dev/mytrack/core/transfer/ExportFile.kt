package dev.mytrack.core.transfer

import dev.mytrack.core.issue.PRIORITY_MESSAGE
import dev.mytrack.core.issue.TAGS_MESSAGE
import dev.mytrack.core.issue.TITLE_MESSAGE
import dev.mytrack.core.project.COLOR_MESSAGE
import dev.mytrack.core.project.COLOR_PATTERN
import dev.mytrack.core.project.KEY_MESSAGE
import dev.mytrack.core.project.KEY_PATTERN
import dev.mytrack.core.project.NAME_MESSAGE
import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotEmpty
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size
import java.time.Instant
import java.time.LocalDate

const val EXPORT_FORMAT = "mytrack"
const val EXPORT_VERSION = 1

/** 내보내기 파일. 형식을 바꾸면 [EXPORT_VERSION] 을 올립니다. */
data class ExportFile(
	val format: String,
	val version: Int,
	val exportedAt: Instant,
	@field:Valid
	val tags: List<ExportTag>,
	@field:Valid
	val projects: List<ExportProject>,
)

data class ExportTag(
	@field:NotBlank
	val name: String,
	@field:Pattern(regexp = COLOR_PATTERN, message = COLOR_MESSAGE)
	val color: String?,
)

data class ExportProject(
	@field:Pattern(regexp = KEY_PATTERN, message = KEY_MESSAGE)
	val key: String,
	@field:NotBlank(message = NAME_MESSAGE)
	@field:Size(max = 100, message = NAME_MESSAGE)
	val name: String,
	val description: String?,
	@field:Pattern(regexp = COLOR_PATTERN, message = COLOR_MESSAGE)
	val color: String,
	/** 지운 이슈의 번호를 다시 쓰지 않도록 함께 옮깁니다. */
	@field:Min(1)
	val nextNumber: Int,
	val archivedAt: Instant?,
	val createdAt: Instant,
	val updatedAt: Instant,
	@field:Valid
	@field:NotEmpty(message = "상태가 하나 이상 있어야 합니다.")
	val states: List<ExportState>,
	@field:Valid
	val issues: List<ExportIssue>,
)

data class ExportState(
	@field:NotBlank
	val name: String,
	val isResolved: Boolean,
)

data class ExportIssue(
	@field:Min(1)
	@field:Max(1_000_000_000)
	val number: Int,
	@field:NotBlank(message = TITLE_MESSAGE)
	@field:Size(max = 200, message = TITLE_MESSAGE)
	val title: String,
	val description: String,
	val state: String,
	@field:Min(0, message = PRIORITY_MESSAGE)
	@field:Max(3, message = PRIORITY_MESSAGE)
	val priority: Int,
	val dueDate: LocalDate?,
	@field:Size(max = 20, message = TAGS_MESSAGE)
	val tags: List<String>,
	val resolvedAt: Instant?,
	val createdAt: Instant,
	val updatedAt: Instant,
)
