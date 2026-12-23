package dev.mytrack.core.issue

import dev.mytrack.core.common.ApiException
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

const val MAX_TAG_LENGTH = 50

@Service
class TagService(private val tags: TagRepository) {

	@Transactional(readOnly = true)
	fun list(ownerId: UUID): List<TagResponse> =
		tags.findAllWithCount(ownerId).map { it.tag.toResponse(it.issueCount) }

	@Transactional
	fun update(ownerId: UUID, id: UUID, request: UpdateTagRequest): TagResponse {
		val tag = tags.findByIdAndOwnerId(id, ownerId) ?: throw tagNotFound()
		request.name?.let { tag.name = it }
		request.color?.let { tag.color = it.orElse(null) }
		try {
			tags.flush()
		} catch (e: DataIntegrityViolationException) {
			if (e.mostSpecificCause.message?.contains("tags_owner_name_idx") != true) throw e
			throw ApiException(HttpStatus.CONFLICT, "이미 있는 태그 이름입니다.")
		}
		return tag.toResponse(tags.countIssues(id))
	}

	@Transactional
	fun delete(ownerId: UUID, id: UUID) {
		if (tags.deleteOwned(id, ownerId) == 0) throw tagNotFound()
	}

	/** 없는 태그는 만듭니다. 저장하지 않은 변경이 있을 때 부르면 중간 상태가 저장되니 먼저 부르세요. */
	@Transactional
	fun findOrCreate(ownerId: UUID, names: List<String?>): Set<Tag> =
		normalize(names).mapTo(mutableSetOf()) { name ->
			tags.findByName(ownerId, name) ?: run {
				tags.insertIfAbsent(ownerId, name)
				checkNotNull(tags.findByName(ownerId, name))
			}
		}

	@Transactional(readOnly = true)
	fun findExisting(ownerId: UUID, names: List<String?>): Set<Tag> =
		normalize(names).mapNotNullTo(mutableSetOf()) { tags.findByName(ownerId, it) }

	/** 항상 같은 순서로 돌려줘, 같은 새 태그를 만드는 요청끼리 교착에 빠지지 않게 합니다. */
	private fun normalize(names: List<String?>): List<String> {
		val trimmed = names.map { it?.trim().orEmpty() }
		if (trimmed.any { it.isEmpty() || it.length > MAX_TAG_LENGTH }) {
			throw ApiException(HttpStatus.BAD_REQUEST, "태그 이름은 1~${MAX_TAG_LENGTH}자입니다.")
		}
		return trimmed.distinctBy { it.lowercase() }.sortedBy { it.lowercase() }
	}

	private fun Tag.toResponse(issueCount: Long) = TagResponse(checkNotNull(id), name, color, issueCount)

	private fun tagNotFound() = ApiException(HttpStatus.NOT_FOUND, "태그를 찾을 수 없습니다.")
}
