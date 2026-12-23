package dev.mytrack.core.auth

import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.annotations.UuidGenerator
import org.hibernate.type.SqlTypes
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import java.time.Instant
import java.util.UUID

@Entity
@Table(name = "refresh_tokens")
class RefreshToken(
	val userId: UUID,
	@JdbcTypeCode(SqlTypes.CHAR)
	val tokenHash: String,
	val expiresAt: Instant,
	val createdAt: Instant,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set
}

interface RefreshTokenRepository : JpaRepository<RefreshToken, UUID> {

	fun findByTokenHash(tokenHash: String): RefreshToken?

	@Modifying
	@Query("delete from RefreshToken t where t.tokenHash = :tokenHash")
	fun deleteByTokenHash(tokenHash: String)

	@Modifying
	@Query("delete from RefreshToken t where t.userId = :userId and t.expiresAt <= :now")
	fun deleteExpired(userId: UUID, now: Instant)
}
