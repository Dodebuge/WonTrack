package dev.mytrack.core.event

import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldMatch
import io.kotest.matchers.string.shouldStartWith
import org.junit.jupiter.api.Test
import java.time.Instant

class UlidTests {

	@Test
	fun `앞 10자리는 시각이다`() {
		// ULID 규격의 예: 1469918176385 ms = 01ARYZ6S41
		UlidGenerator().next(Instant.ofEpochMilli(1469918176385)).let {
			it shouldStartWith "01ARYZ6S41"
			it shouldMatch "[0-9A-HJKMNP-TV-Z]{26}"
		}
	}

	@Test
	fun `같은 시각이거나 시계가 뒤로 가도 만든 순서대로 커진다`() {
		val ulids = UlidGenerator()
		val now = Instant.ofEpochMilli(1_800_000_000_000)

		val ids = List(1_000) { ulids.next(now) } + ulids.next(now.minusSeconds(5)) + ulids.next(now.plusMillis(1))

		ids shouldBe ids.sorted()
		ids.distinct().size shouldBe ids.size
	}
}
