package dev.mytrack.core.auth

import org.springframework.stereotype.Component
import java.time.Clock
import java.time.Duration
import java.time.Instant

/**
 * 1분에 5번까지만 로그인 실패를 허용합니다. core-api 는 한 대만 돌리므로 메모리에 둡니다.
 *
 * 비밀번호를 확인하기 전에 횟수를 먼저 올려, 동시에 여러 요청을 보내도 제한을 넘지 못합니다.
 */
@Component
class LoginRateLimiter(private val clock: Clock) {

	private class Window(val endsAt: Instant, var attempts: Int = 0)

	private val windows = HashMap<String, Window>()

	/** 시도할 수 있으면 null, 막혔으면 기다려야 하는 시간. */
	@Synchronized
	fun tryAcquire(key: String): Duration? {
		val now = clock.instant()
		windows.values.removeIf { it.endsAt <= now }
		val window = windows.getOrPut(key) { Window(now + WINDOW) }
		if (window.attempts >= MAX_ATTEMPTS) return Duration.between(now, window.endsAt)
		window.attempts++
		return null
	}

	@Synchronized
	fun reset(key: String) {
		windows.remove(key)
	}

	private companion object {
		const val MAX_ATTEMPTS = 5
		val WINDOW: Duration = Duration.ofMinutes(1)
	}
}
