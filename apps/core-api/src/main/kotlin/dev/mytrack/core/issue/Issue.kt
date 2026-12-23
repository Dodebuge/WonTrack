package dev.mytrack.core.issue

import dev.mytrack.core.project.Project
import dev.mytrack.core.project.ProjectState
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.GeneratedValue
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.JoinTable
import jakarta.persistence.ManyToMany
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import jakarta.persistence.Version
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.annotations.UuidGenerator
import org.hibernate.type.SqlTypes
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Entity
@Table(name = "issues")
class Issue(
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "project_id")
	val project: Project,
	val number: Int,
	var title: String,
	var description: String,
	state: ProjectState,
	@JdbcTypeCode(SqlTypes.SMALLINT)
	var priority: Int,
	var dueDate: LocalDate?,
	val createdAt: Instant,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "state_id")
	var state: ProjectState = state
		protected set

	var resolvedAt: Instant? = if (state.isResolved) createdAt else null
		protected set

	/** 번호 순서대로 칸 맨 뒤에 놓입니다. */
	var boardRank: String = number.toString(36).padStart(6, '0')
		protected set

	var updatedAt: Instant = createdAt

	@Version
	var version: Int = 1
		protected set

	@ManyToMany
	@JoinTable(
		name = "issue_tags",
		joinColumns = [JoinColumn(name = "issue_id")],
		inverseJoinColumns = [JoinColumn(name = "tag_id")],
	)
	val tags: MutableSet<Tag> = mutableSetOf()

	/** 완료 계열끼리 옮길 때는 처음 완료한 시각을 유지합니다. */
	fun moveTo(newState: ProjectState, now: Instant) {
		state = newState
		resolvedAt = if (newState.isResolved) resolvedAt ?: now else null
	}
}

interface IssueRepository : JpaRepository<Issue, UUID> {

	@Query(
		"""
		select i from Issue i join fetch i.project p join fetch i.state left join fetch i.tags
		where i.id = :id and p.ownerId = :ownerId
		""",
	)
	fun findOwned(ownerId: UUID, id: UUID): Issue?

	@Query(
		"""
		select i from Issue i join fetch i.project p join fetch i.state left join fetch i.tags
		where p.key = :projectKey and i.number = :number and p.ownerId = :ownerId
		""",
	)
	fun findOwned(ownerId: UUID, projectKey: String, number: Int): Issue?
}
