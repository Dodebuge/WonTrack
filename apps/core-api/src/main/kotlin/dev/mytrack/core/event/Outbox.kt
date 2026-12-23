package dev.mytrack.core.event

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.json.JsonMapper
import java.sql.Timestamp
import java.time.Clock
import java.time.Instant
import java.util.UUID

private const val EVENT_VERSION = 1

private data class Event(
	val id: String,
	val type: String,
	val occurredAt: Instant,
	val ownerId: UUID,
	val version: Int,
	val data: Map<String, Any?>,
)

/**
 * 변경과 같은 트랜잭션에서 이벤트를 적어, 저장된 변경의 이벤트가 빠지지 않게 합니다.
 * 형식은 contracts/events 가 기준이며, 바꿀 때는 버전을 올립니다.
 */
@Component
class Outbox(private val jdbc: JdbcClient, private val json: JsonMapper, private val clock: Clock) {

	private val ulids = UlidGenerator()

	@Transactional(propagation = Propagation.MANDATORY)
	fun record(ownerId: UUID, type: String, vararg data: Pair<String, Any?>) {
		val now = clock.instant()
		val event = Event(ulids.next(now), type, now, ownerId, EVENT_VERSION, mapOf(*data))
		jdbc.sql("insert into outbox (id, type, payload, created_at) values (?, ?, ?::jsonb, ?)")
			.params(event.id, type, json.writeValueAsString(event), Timestamp.from(now))
			.update()
	}
}
