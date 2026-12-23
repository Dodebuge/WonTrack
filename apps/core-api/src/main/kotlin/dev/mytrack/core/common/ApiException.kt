package dev.mytrack.core.common

import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.ErrorResponseException

/** 클라이언트에 그대로 보여줄 오류. [ApiExceptionHandler] 가 Problem Details 로 바꿉니다. */
class ApiException(status: HttpStatus, detail: String) :
	ErrorResponseException(status, ProblemDetail.forStatusAndDetail(status, detail), null)

const val VERSION_CONFLICT = "다른 곳에서 먼저 바뀌었습니다. 다시 불러와 주세요."

fun checkVersion(requested: Int?, current: Int) {
	if (requested != current) throw ApiException(HttpStatus.CONFLICT, VERSION_CONFLICT)
}
