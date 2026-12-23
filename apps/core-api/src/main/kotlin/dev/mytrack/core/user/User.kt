package dev.mytrack.core.user

import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.UuidGenerator
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant
import java.util.UUID

@Entity
@Table(name = "users")
class User(
	val email: String,
	val passwordHash: String,
	val displayName: String,
	val timezone: String,
	val createdAt: Instant,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set
}

interface UserRepository : JpaRepository<User, UUID> {
	fun findByEmail(email: String): User?
}

fun normalizeEmail(email: String) = email.trim().lowercase()
