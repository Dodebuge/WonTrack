package dev.mytrack.core.common

import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.json.JsonMapper
import java.security.MessageDigest
import java.sql.Timestamp
import java.time.Clock
import java.time.Duration
import java.util.HexFormat
import java.util.UUID

const val IDEMPOTENCY_KEY = "Idempotency-Key"
private const val MAX_KEY_LENGTH = 200
private val KEEP: Duration = Duration.ofHours(24)

/** 네트워크 오류로 다시 보낸 생성 요청이 두 번 처리되지 않게 합니다. */
@Component
class Idempotency(private val jdbc: JdbcClient, private val json: JsonMapper, private val clock: Clock) {

	/**
	 * 키 기록과 [action] 이 한 트랜잭션이라, 실패하면 키도 남지 않아 다시 시도할 수 있습니다.
	 * 같은 키가 동시에 오면 늦은 쪽은 insert 에서 먼저 온 쪽이 끝나기를 기다립니다.
	 */
	@Transactional
	fun <T : Any> once(
		ownerId: UUID,
		key: String?,
		operation: String,
		request: Any,
		responseType: Class<T>,
		action: () -> T,
	): T {
		if (key == null) return action()
		if (key.isBlank() || key.length > MAX_KEY_LENGTH) {
			throw ApiException(HttpStatus.BAD_REQUEST, "$IDEMPOTENCY_KEY 는 1~${MAX_KEY_LENGTH}자입니다.")
		}

		val now = clock.instant()
		val hash = sha256("$operation\n${json.writeValueAsString(request)}")
		jdbc.sql("delete from idempotency_keys where owner_id = ? and created_at < ?")
			.params(ownerId, Timestamp.from(now - KEEP)).update()
		val isNew = jdbc.sql(
			"""
			insert into idempotency_keys (owner_id, key, request_hash, created_at) values (?, ?, ?, ?)
			on conflict do nothing
			""",
		).params(ownerId, key, hash, Timestamp.from(now)).update() == 1

		if (isNew) {
			val response = action()
			jdbc.sql("update idempotency_keys set response = ? where owner_id = ? and key = ?")
				.params(json.writeValueAsString(response), ownerId, key).update()
			return response
		}

		val (savedHash, savedResponse) = jdbc
			.sql("select request_hash, response from idempotency_keys where owner_id = ? and key = ?")
			.params(ownerId, key)
			.query { row, _ -> row.getString(1) to row.getString(2) }
			.single()
		if (savedHash != hash) {
			throw ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "같은 ${IDEMPOTENCY_KEY} 로 다른 내용을 보냈습니다.")
		}
		return json.readValue(savedResponse, responseType)
	}

	private fun sha256(text: String): String =
		HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.toByteArray()))
}
