package dev.mytrack.core.user

import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.stereotype.Component
import java.time.Clock

@ConfigurationProperties("mytrack.admin")
class AdminProperties(val email: String, val password: String, val displayName: String)

/** 사용자가 한 명도 없으면 환경 변수로 첫 사용자를 만듭니다. */
@Component
class FirstUserInitializer(
	private val properties: AdminProperties,
	private val users: UserRepository,
	private val passwordEncoder: PasswordEncoder,
	private val clock: Clock,
) : ApplicationRunner {

	private val log = LoggerFactory.getLogger(javaClass)

	override fun run(args: ApplicationArguments) {
		if (users.count() > 0) return
		if (properties.email.isBlank() || properties.password.isBlank()) {
			log.warn("사용자가 없습니다. MYTRACK_ADMIN_EMAIL 과 MYTRACK_ADMIN_PASSWORD 를 설정하고 다시 시작하세요.")
			return
		}
		users.save(
			User(
				email = normalizeEmail(properties.email),
				passwordHash = checkNotNull(passwordEncoder.encode(properties.password)),
				displayName = properties.displayName,
				timezone = "Asia/Seoul",
				createdAt = clock.instant(),
			),
		)
		log.info("첫 사용자를 만들었습니다.")
	}
}
