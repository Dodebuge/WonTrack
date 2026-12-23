package dev.mytrack.core.user

import org.springframework.security.oauth2.jwt.Jwt
import java.util.UUID

/** 로그인한 사용자의 id. */
val Jwt.userId: UUID get() = UUID.fromString(subject)
