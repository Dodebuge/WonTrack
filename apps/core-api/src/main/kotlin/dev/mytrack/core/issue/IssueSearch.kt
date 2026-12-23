package dev.mytrack.core.issue

import dev.mytrack.core.common.ApiException
import dev.mytrack.core.user.endOfWeek
import jakarta.persistence.EntityManager
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.util.Base64
import java.util.UUID

private const val LIMIT_MESSAGE = "limit 은 1~100입니다."

/** `GET /issues` 의 쿼리. 뜻은 docs/API.md 참고. */
class IssueQuery(
	val projectId: UUID? = null,
	val q: String? = null,
	val state: List<String>? = null,
	val resolved: Boolean? = null,
	val priority: List<Int>? = null,
	val tag: String? = null,
	val due: String? = null,
	val sort: String? = null,
	val cursor: String? = null,
	@field:Min(1, message = LIMIT_MESSAGE)
	@field:Max(100, message = LIMIT_MESSAGE)
	val limit: Int? = null,
)

class IssuePage(val items: List<Issue>, val nextCursor: String?)

private enum class SortField(val expression: String, val parse: (String) -> Any, val valueOf: (Issue) -> Any?) {
	PRIORITY("i.priority", String::toInt, { it.priority }),
	DUE("coalesce(i.dueDate, :noDue)", LocalDate::parse, { it.dueDate }),
	UPDATED("i.updatedAt", Instant::parse, { it.updatedAt }),
	CREATED("i.createdAt", Instant::parse, { it.createdAt }),
	RANK("i.boardRank", { it }, { it.boardRank }),
}

@Component
class IssueSearch(private val entityManager: EntityManager) {

	fun search(ownerId: UUID, query: IssueQuery, today: LocalDate): IssuePage {
		val sortText = query.sort ?: "-created"
		val descending = sortText.startsWith("-")
		val sort = SortField.entries.find { it.name.lowercase() == sortText.removePrefix("-") }
			?: throw badRequest("sort 는 priority, due, updated, created, rank 중 하나입니다.")
		// 마감이 없으면 정렬 방향과 상관없이 맨 뒤로 보냅니다.
		val noDue = if (descending) LocalDate.of(1, 1, 1) else LocalDate.of(9999, 12, 31)
		val limit = query.limit ?: 50

		val conditions = mutableListOf("p.ownerId = :ownerId")
		val params = mutableMapOf<String, Any>("ownerId" to ownerId)
		fun where(condition: String, vararg values: Pair<String, Any>) {
			conditions += condition
			params += values
		}

		if (sort == SortField.DUE) params["noDue"] = noDue
		if (query.projectId != null) where("p.id = :projectId", "projectId" to query.projectId)
		else where("p.archivedAt is null")
		query.q?.split(Regex("\\s+"))?.filter { it.isNotEmpty() }?.forEachIndexed { index, word ->
			where(
				"""
				(i.title ilike :q$index escape '!' or i.description ilike :q$index escape '!'
				or concat(p.key, '-', cast(i.number as string)) ilike :q$index escape '!')
				""",
				"q$index" to "%${word.replace(Regex("[!%_]"), "!$0")}%",
			)
		}
		query.state?.let { where("s.name in :states", "states" to it) }
		query.resolved?.let { where(if (it) "i.resolvedAt is not null" else "i.resolvedAt is null") }
		query.priority?.let { where("i.priority in :priorities", "priorities" to it) }
		query.tag?.let {
			where("exists (select t.id from i.tags t where lower(t.name) = lower(:tag))", "tag" to it.trim())
		}
		when (val due = query.due) {
			null -> Unit
			"none" -> where("i.dueDate is null")
			"overdue" -> where("i.dueDate < :today and i.resolvedAt is null", "today" to today)
			"today" -> where("i.dueDate = :today", "today" to today)
			"week" -> where("i.dueDate between :from and :to", "from" to today, "to" to today.endOfWeek())
			else -> {
				val (from, to) = parseRange(due)
				where("i.dueDate between :from and :to", "from" to from, "to" to to)
			}
		}
		query.cursor?.let {
			val (value, id) = decodeCursor(it, sortText, sort)
			val op = if (descending) "<" else ">"
			where(
				"(${sort.expression} $op :lastValue or (${sort.expression} = :lastValue and i.id $op :lastId))",
				"lastValue" to value, "lastId" to id,
			)
		}

		val direction = if (descending) "desc" else "asc"
		val found = entityManager.createQuery(
			"""
			select i from Issue i join fetch i.project p join fetch i.state s
			where ${conditions.joinToString(" and ")}
			order by ${sort.expression} $direction, i.id $direction
			""",
			Issue::class.java,
		)
			.apply { params.forEach { (name, value) -> setParameter(name, value) } }
			.setMaxResults(limit + 1) // 다음 쪽이 있는지 보려고 하나 더 읽습니다
			.resultList

		val items = found.take(limit)
		val next = items.lastOrNull()?.takeIf { found.size > limit }?.let { last ->
			encodeCursor(sortText, sort.valueOf(last) ?: noDue, checkNotNull(last.id))
		}
		return IssuePage(items, next)
	}

	private fun parseRange(text: String): Pair<LocalDate, LocalDate> = try {
		val (from, to) = text.split("..", limit = 2).also { require(it.size == 2) }
		LocalDate.parse(from) to LocalDate.parse(to)
	} catch (e: IllegalArgumentException) {
		throw invalidDue()
	} catch (e: DateTimeParseException) {
		throw invalidDue()
	}

	private fun encodeCursor(sort: String, value: Any, id: UUID): String =
		Base64.getUrlEncoder().withoutPadding().encodeToString("$sort|$value|$id".toByteArray())

	private fun decodeCursor(cursor: String, sortText: String, sort: SortField): Pair<Any, UUID> =
		runCatching {
			val (cursorSort, value, id) = String(Base64.getUrlDecoder().decode(cursor)).split("|", limit = 3)
			require(cursorSort == sortText)
			sort.parse(value) to UUID.fromString(id)
		}.getOrElse { throw badRequest("cursor 가 올바르지 않습니다.") }

	private fun invalidDue() =
		badRequest("due 는 overdue, today, week, none 또는 2026-12-01..2026-12-31 형식입니다.")

	private fun badRequest(detail: String) = ApiException(HttpStatus.BAD_REQUEST, detail)
}
