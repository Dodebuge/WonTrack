package dev.mytrack.core.common

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.slf4j.LoggerFactory
import org.slf4j.MDC
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter
import java.util.UUID

/** 요청마다 한 줄 기록합니다. 토큰이 남지 않도록 헤더, 본문, 쿼리는 적지 않습니다. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE) // 인증에서 거절된 요청도 남도록 보안 필터보다 먼저
class RequestLogFilter : OncePerRequestFilter() {

	private val log = LoggerFactory.getLogger(javaClass)

	override fun shouldNotFilter(request: HttpServletRequest) = request.requestURI == "/health"

	override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
		val requestId = UUID.randomUUID().toString()
		val startedAt = System.nanoTime()
		response.setHeader("X-Request-Id", requestId)
		MDC.putCloseable("requestId", requestId).use {
			try {
				chain.doFilter(request, response)
			} finally {
				val durationMs = (System.nanoTime() - startedAt) / 1_000_000
				log.atInfo()
					.addKeyValue("method", request.method)
					.addKeyValue("path", request.requestURI)
					.addKeyValue("status", response.status)
					.addKeyValue("durationMs", durationMs)
					.log("{} {} {} {}ms", request.method, request.requestURI, response.status, durationMs)
			}
		}
	}
}
