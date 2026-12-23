package dev.mytrack.core

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@IntegrationTest
class HealthTests(@Autowired private val mockMvc: MockMvc) {

	@Test
	fun `health 는 로그인 없이 UP 을 돌려준다`() {
		mockMvc.get("/health").andExpect {
			status { isOk() }
			jsonPath("$.status") { value("UP") }
		}
	}
}
