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
import org.hibernate.annotations.BatchSize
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
	boardRank: String,
	@JdbcTypeCode(SqlTypes.SMALLINT)
	var priority: Int,
	var dueDate: LocalDate?,
	val createdAt: Instant,
	resolvedAt: Instant? = if (state.isResolved) createdAt else null,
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

	var resolvedAt: Instant? = resolvedAt
		protected set

	/** 칸 안 순서. [BoardRank] 참고. */
	var boardRank: String = boardRank
		protected set

	var updatedAt: Instant = createdAt

	@Version
	var version: Int = 1
		protected set

	@ManyToMany
	@BatchSize(size = 100) // 목록에서 이슈마다 따로 읽지 않게
	@JoinTable(
		name = "issue_tags",
		joinColumns = [JoinColumn(name = "issue_id")],
		inverseJoinColumns = [JoinColumn(name = "tag_id")],
	)
	val tags: MutableSet<Tag> = mutableSetOf()

	/** 완료 계열끼리 옮길 때는 처음 완료한 시각을 유지합니다. */
	fun moveTo(newState: ProjectState, newRank: String, now: Instant) {
		state = newState
		boardRank = newRank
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

	@Query(
		"""
		select i from Issue i join fetch i.project p join fetch i.state left join fetch i.tags
		where i.id in :ids and p.ownerId = :ownerId
		""",
	)
	fun findAllOwned(ownerId: UUID, ids: Collection<UUID>): List<Issue>

	/** 내보내기용. 보드에 보이는 순서대로입니다. */
	@Query(
		"""
		select i from Issue i join fetch i.project p join fetch i.state s left join fetch i.tags
		where p.ownerId = :ownerId order by s.position, i.boardRank
		""",
	)
	fun findAllWithTags(ownerId: UUID): List<Issue>

	/** 완료하지 않은 이슈 중 [until] 까지 마감이거나, 마감 없이 긴급한 것. */
	@Query(
		"""
		select i from Issue i join fetch i.project p join fetch i.state
		where p.ownerId = :ownerId and p.archivedAt is null and i.resolvedAt is null
		  and (i.dueDate <= :until or (i.dueDate is null and i.priority = 0))
		order by i.dueDate, i.priority, i.createdAt, i.id
		""",
	)
	fun findForToday(ownerId: UUID, until: LocalDate): List<Issue>

	// 아래 순서 조회는 프로젝트를 잠근 뒤에 불러야 합니다.

	@Query("select i.boardRank from Issue i where i.id = :id and i.state.id = :stateId")
	fun findRank(id: UUID, stateId: UUID): String?

	@Query("select max(i.boardRank) from Issue i where i.state.id = :stateId")
	fun findLastRank(stateId: UUID): String?

	@Query("select min(i.boardRank) from Issue i where i.state.id = :stateId and i.boardRank > :rank")
	fun findRankAfter(stateId: UUID, rank: String): String?

	@Query("select max(i.boardRank) from Issue i where i.state.id = :stateId and i.boardRank < :rank")
	fun findRankBefore(stateId: UUID, rank: String): String?
}
