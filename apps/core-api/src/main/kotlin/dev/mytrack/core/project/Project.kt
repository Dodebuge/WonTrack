package dev.mytrack.core.project

import jakarta.persistence.CascadeType
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.GeneratedValue
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.LockModeType
import jakarta.persistence.ManyToOne
import jakarta.persistence.OneToMany
import jakarta.persistence.OrderBy
import jakarta.persistence.Table
import jakarta.persistence.Version
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.annotations.UuidGenerator
import org.hibernate.type.SqlTypes
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import java.time.Instant
import java.util.UUID

/** `next_number` 는 [ProjectRepository.takeNextNumber] 로만 바꾸므로 여기에 두지 않습니다. */
@Entity
@Table(name = "projects")
class Project(
	val ownerId: UUID,
	var key: String,
	var name: String,
	var description: String?,
	@JdbcTypeCode(SqlTypes.CHAR)
	var color: String,
	val createdAt: Instant,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set

	var archivedAt: Instant? = null
	var updatedAt: Instant = createdAt

	@Version
	var version: Int = 1
		protected set

	@OneToMany(mappedBy = "project", cascade = [CascadeType.PERSIST])
	@OrderBy("position")
	val states: MutableList<ProjectState> = mutableListOf()

	fun addState(name: String, isResolved: Boolean) {
		states += ProjectState(this, name, states.size, isResolved)
	}
}

@Entity
@Table(name = "project_states")
class ProjectState(
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "project_id")
	val project: Project,
	val name: String,
	val position: Int,
	val isResolved: Boolean,
) {
	@Id
	@GeneratedValue
	@UuidGenerator(style = UuidGenerator.Style.VERSION_7)
	var id: UUID? = null
		protected set
}

interface IssueCount {
	val projectId: UUID
	val total: Long
	val open: Long
}

interface ProjectRepository : JpaRepository<Project, UUID> {

	fun findByIdAndOwnerId(id: UUID, ownerId: UUID): Project?

	@Query(
		"""
		select distinct p from Project p left join fetch p.states
		where p.ownerId = :ownerId
		  and ((:archived = true and p.archivedAt is not null) or (:archived = false and p.archivedAt is null))
		order by p.createdAt, p.id
		""",
	)
	fun findAllWithStates(ownerId: UUID, archived: Boolean): List<Project>

	/** 이슈 생성도 같은 행을 잠그므로, 삭제를 확인하는 사이에 이슈가 늘지 않습니다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select p from Project p where p.id = :id and p.ownerId = :ownerId")
	fun findForUpdate(id: UUID, ownerId: UUID): Project?

	/** 보드 순서를 정하는 동안 같은 프로젝트의 다른 이동과 생성을 막습니다. */
	@Query("select id from projects where id = :id for update", nativeQuery = true)
	fun lock(id: UUID): UUID?

	/** 이슈 번호를 하나 발급합니다. 행 잠금이 트랜잭션 끝까지 유지되어 동시에 불러도 겹치지 않습니다. */
	@Query(
		"update projects set next_number = next_number + 1 where id = :id returning next_number - 1",
		nativeQuery = true,
	)
	fun takeNextNumber(id: UUID): Int?

	@Query("select next_number from projects where id = :id", nativeQuery = true)
	fun findNextNumber(id: UUID): Int

	@Modifying
	@Query("update projects set next_number = :nextNumber where id = :id", nativeQuery = true)
	fun setNextNumber(id: UUID, nextNumber: Int)

	@Query("select p.key from Project p where p.ownerId = :ownerId and p.key in :keys order by p.key")
	fun findUsedKeys(ownerId: UUID, keys: Collection<String>): List<String>

	@Query("select count(i) from Issue i where i.project.id = :id")
	fun countIssues(id: UUID): Long

	@Query("select count(i) from Issue i where i.project.id = :id and i.resolvedAt is null")
	fun countOpenIssues(id: UUID): Long

	@Query(
		"""
		select i.project.id as projectId, count(i) as total, count(case when i.resolvedAt is null then 1 end) as open
		from Issue i where i.project.ownerId = :ownerId group by i.project.id
		""",
	)
	fun countIssuesByProject(ownerId: UUID): List<IssueCount>

	/** 상태와 이슈는 DB 의 on delete cascade 로 함께 지워집니다. */
	@Modifying
	@Query("delete from Project p where p.id = :id")
	fun deleteWithIssues(id: UUID)
}
