package dev.mytrack.core.issue

import java.time.DateTimeException
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

data class QuickAdd(val title: String, val priority: Int?, val tags: List<String>, val dueDate: LocalDate?)

private val PRIORITIES = mapOf(
	"!긴급" to 0, "!높음" to 1, "!보통" to 2, "!낮음" to 3,
	"!1" to 0, "!2" to 1, "!3" to 2, "!4" to 3,
)
private val WEEKDAYS = listOf("월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일")
	.zip(DayOfWeek.entries).toMap()
private val MONTH_DAY = Regex("(\\d{1,2})/(\\d{1,2})")
private val FULL_DATE = Regex("(\\d{4})-(\\d{2})-(\\d{2})")
private val SPACES = Regex("\\s+")

/** 빠른 추가 한 줄을 해석합니다. 문법은 docs/API.md 5절. */
fun parseQuickAdd(text: String, today: LocalDate): QuickAdd {
	val words = text.trim().split(SPACES)
	val dueIndex = words.indexOfLast { parseDate(it, today) != null }
	var priority: Int? = null
	val tags = mutableListOf<String>()
	val title = mutableListOf<String>()

	words.forEachIndexed { index, word ->
		when {
			index == dueIndex -> Unit
			word in PRIORITIES -> priority = PRIORITIES[word]
			word.startsWith("#") && word.length > 1 -> tags += word.drop(1)
			else -> title += word
		}
	}
	return QuickAdd(title.joinToString(" "), priority, tags, words.getOrNull(dueIndex)?.let { parseDate(it, today) })
}

private fun parseDate(word: String, today: LocalDate): LocalDate? {
	when (word) {
		"오늘" -> return today
		"내일" -> return today.plusDays(1)
		"모레" -> return today.plusDays(2)
	}
	WEEKDAYS[word]?.let { return today.with(TemporalAdjusters.next(it)) }
	FULL_DATE.matchEntire(word)?.destructured?.let { (year, month, day) ->
		return dateOrNull(year.toInt(), month.toInt(), day.toInt())
	}
	MONTH_DAY.matchEntire(word)?.destructured?.let { (month, day) ->
		return (today.year..today.year + 1)
			.mapNotNull { dateOrNull(it, month.toInt(), day.toInt()) }
			.firstOrNull { it >= today }
	}
	return null
}

private fun dateOrNull(year: Int, month: Int, day: Int): LocalDate? = try {
	LocalDate.of(year, month, day)
} catch (_: DateTimeException) {
	null
}
