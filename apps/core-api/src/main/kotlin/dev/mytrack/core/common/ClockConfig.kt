package dev.mytrack.core.common

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock
import java.time.Duration

@Configuration
class ClockConfig {

	/** PostgreSQL 과 같은 마이크로초 단위라, 저장 직후의 응답과 다시 읽은 값이 같습니다. */
	@Bean
	fun clock(): Clock = Clock.tick(Clock.systemUTC(), Duration.ofNanos(1_000))
}
