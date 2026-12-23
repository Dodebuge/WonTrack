package dev.mytrack.core.user

import dev.mytrack.core.common.ApiException
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import java.util.UUID

/** 마감은 날짜만 있으므로 "오늘"은 사용자 시간대로 정합니다. */
@Component
class UserCalendar(private val users: UserRepository, private val clock: Clock) {

	fun today(userId: UUID): LocalDate {
		val user = users.findByIdOrNull(userId)
			?: throw ApiException(HttpStatus.UNAUTHORIZED, "사용자를 찾을 수 없습니다.")
		return LocalDate.now(clock.withZone(ZoneId.of(user.timezone)))
	}
}

/** 월요일에 시작하는 주의 일요일. 일요일이면 그날입니다. */
fun LocalDate.endOfWeek(): LocalDate = with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY))
