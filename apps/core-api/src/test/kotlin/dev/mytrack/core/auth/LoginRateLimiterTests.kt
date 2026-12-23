package dev.mytrack.core.auth

import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset

class LoginRateLimiterTests {

	private var now = Instant.parse("2026-12-22T00:00:00Z")
	private val limiter = LoginRateLimiter(object : Clock() {
		override fun instant() = now
		override fun getZone() = ZoneOffset.UTC
		override fun withZone(zone: java.time.ZoneId?) = this
	})

	@Test
	fun `다섯 번까지 허용하고 여섯 번째는 남은 시간을 알려준다`() {
		repeat(5) { limiter.tryAcquire("a").shouldBeNull() }
		now += Duration.ofSeconds(20)

		limiter.tryAcquire("a") shouldBe Duration.ofSeconds(40)
		limiter.tryAcquire("b").shouldBeNull()
	}

	@Test
	fun `1분이 지나거나 성공하면 다시 시도할 수 있다`() {
		repeat(5) { limiter.tryAcquire("a") }
		now += Duration.ofMinutes(1)
		limiter.tryAcquire("a").shouldBeNull()

		repeat(4) { limiter.tryAcquire("a") }
		limiter.reset("a")
		limiter.tryAcquire("a").shouldBeNull()
	}
}
