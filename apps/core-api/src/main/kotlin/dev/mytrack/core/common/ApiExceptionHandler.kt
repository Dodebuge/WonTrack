package dev.mytrack.core.common

import org.slf4j.LoggerFactory
import org.springframework.dao.OptimisticLockingFailureException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.context.request.WebRequest
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

data class FieldProblem(val field: String, val message: String)

/** 모든 오류를 RFC 9457 Problem Details 로 돌려줍니다. */
@RestControllerAdvice
class ApiExceptionHandler : ResponseEntityExceptionHandler() {

	private val log = LoggerFactory.getLogger(javaClass)

	override fun handleMethodArgumentNotValid(
		ex: MethodArgumentNotValidException,
		headers: HttpHeaders,
		status: HttpStatusCode,
		request: WebRequest,
	): ResponseEntity<Any>? {
		val problem = ProblemDetail.forStatusAndDetail(status, "입력값이 올바르지 않습니다.")
		problem.setProperty("errors", ex.bindingResult.fieldErrors.map {
			// 형식이 틀린 쿼리 값의 기본 메시지에는 내부 클래스 이름이 들어 있어 쓰지 않습니다.
			FieldProblem(it.field, it.defaultMessage?.takeUnless { _ -> it.isBindingFailure } ?: "올바르지 않은 값입니다.")
		})
		return handleExceptionInternal(ex, problem, headers, status, request)
	}

	/** 같은 version 으로 동시에 들어온 수정 중 늦은 쪽. */
	@ExceptionHandler(OptimisticLockingFailureException::class)
	fun handleConflict(ex: OptimisticLockingFailureException): ProblemDetail =
		ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, VERSION_CONFLICT)

	@ExceptionHandler(Exception::class)
	fun handleUnexpected(ex: Exception): ProblemDetail {
		log.error("처리하지 못한 오류", ex)
		return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "서버 오류가 발생했습니다.")
	}
}
