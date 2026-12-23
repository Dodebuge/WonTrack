package dev.mytrack.core

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@SpringBootTest
@AutoConfigureMockMvc
class HealthTests(@Autowired private val mockMvc: MockMvc) {

	@Test
	fun `health 는 UP 을 돌려준다`() {
		mockMvc.get("/health").andExpect {
			status { isOk() }
			jsonPath("$.status") { value("UP") }
		}
	}
}
