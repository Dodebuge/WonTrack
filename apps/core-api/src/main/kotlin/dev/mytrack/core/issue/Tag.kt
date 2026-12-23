package dev.mytrack.core.issue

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
import java.util.UUID

@Entity
@Table(name = "tags")
class Tag(
	val ownerId: UUID,
	var name: String,
	@JdbcTypeCode(SqlTypes.CHAR)
	var color: String?,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set
}

interface TagRepository : JpaRepository<Tag, UUID> {

	/** 다른 요청이 같은 태그를 동시에 만들어도 실패하지 않습니다. */
	@Modifying
	@Query(
		"""
		insert into tags (id, owner_id, name) values (uuidv7(), :ownerId, :name)
		on conflict (owner_id, lower(name)) do nothing
		""",
		nativeQuery = true,
	)
	fun insertIfAbsent(ownerId: UUID, name: String)

	@Query("select t from Tag t where t.ownerId = :ownerId and lower(t.name) = lower(:name)")
	fun findByName(ownerId: UUID, name: String): Tag?

	fun findByIdAndOwnerId(id: UUID, ownerId: UUID): Tag?

	@Query(
		"""
		select t as tag, (select count(i) from Issue i join i.tags it where it = t) as issueCount
		from Tag t where t.ownerId = :ownerId order by lower(t.name)
		""",
	)
	fun findAllWithCount(ownerId: UUID): List<TagWithCount>

	@Query("select count(i) from Issue i join i.tags t where t.id = :id")
	fun countIssues(id: UUID): Long

	/** issue_tags 는 DB 의 on delete cascade 로 함께 지워집니다. */
	@Modifying
	@Query("delete from Tag t where t.id = :id and t.ownerId = :ownerId")
	fun deleteOwned(id: UUID, ownerId: UUID): Int
}

interface TagWithCount {
	val tag: Tag
	val issueCount: Long
}
