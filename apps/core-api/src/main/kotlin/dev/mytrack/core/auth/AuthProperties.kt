package dev.mytrack.core.auth

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

@ConfigurationProperties("mytrack.auth")
class AuthProperties(
	val issuer: String,
	val privateKey: String,
	val accessTokenTtl: Duration,
	val refreshTokenTtl: Duration,
	val secureCookie: Boolean,
)
