package dev.mytrack.core.auth

import dev.mytrack.core.common.ApiException
import jakarta.servlet.DispatcherType
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.invoke
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.security.web.AuthenticationEntryPoint
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.access.AccessDeniedHandler
import org.springframework.security.web.util.matcher.DispatcherTypeRequestMatcher
import org.springframework.web.servlet.HandlerExceptionResolver

@Configuration
class SecurityConfig(
	@Qualifier("handlerExceptionResolver") private val exceptionResolver: HandlerExceptionResolver,
) {

	@Bean
	fun passwordEncoder(): PasswordEncoder = Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()

	@Bean
	fun securityFilterChain(http: HttpSecurity): SecurityFilterChain {
		// 보안 필터에서 난 오류도 ApiExceptionHandler 를 거쳐 같은 형식으로 나갑니다.
		val unauthorized = AuthenticationEntryPoint { request, response, _ ->
			response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
			exceptionResolver.resolveException(
				request, response, null, ApiException(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다."),
			)
		}
		val forbidden = AccessDeniedHandler { request, response, _ ->
			exceptionResolver.resolveException(
				request, response, null, ApiException(HttpStatus.FORBIDDEN, "권한이 없습니다."),
			)
		}

		http {
			// 쿠키를 쓰는 것은 /auth/refresh 와 /auth/logout 뿐이고 SameSite=Strict 로 막습니다.
			csrf { disable() }
			sessionManagement { sessionCreationPolicy = SessionCreationPolicy.STATELESS }
			authorizeHttpRequests {
				authorize(DispatcherTypeRequestMatcher(DispatcherType.ERROR), permitAll)
				authorize(HttpMethod.GET, "/health", permitAll)
				authorize(HttpMethod.GET, "/api/.well-known/jwks.json", permitAll)
				authorize(HttpMethod.POST, "/api/v1/auth/*", permitAll)
				authorize(anyRequest, authenticated)
			}
			oauth2ResourceServer {
				jwt { }
				authenticationEntryPoint = unauthorized
				accessDeniedHandler = forbidden
			}
			exceptionHandling {
				authenticationEntryPoint = unauthorized
				accessDeniedHandler = forbidden
			}
		}
		return http.build()
	}
}
