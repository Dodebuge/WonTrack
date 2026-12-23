package dev.mytrack.core.common

import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.ErrorResponseException

/** 클라이언트에 그대로 보여줄 오류. [ApiExceptionHandler] 가 Problem Details 로 바꿉니다. */
class ApiException(status: HttpStatus, detail: String) :
	ErrorResponseException(status, ProblemDetail.forStatusAndDetail(status, detail), null)
