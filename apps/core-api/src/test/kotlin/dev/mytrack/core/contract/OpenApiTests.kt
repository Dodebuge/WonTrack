package dev.mytrack.core.contract

import dev.mytrack.core.IntegrationTest
import dev.mytrack.core.TestApi
import io.kotest.assertions.withClue
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired

@IntegrationTest
class OpenApiTests(@Autowired private val api: TestApi) {

	/** 다르면 `./gradlew updateOpenApi` 로 다시 만들고, 바뀐 내용을 확인한 뒤 커밋합니다. */
	@Test
	fun `커밋한 명세가 코드와 같다`() {
		val generated = api.newUser().openApiYaml()

		if (System.getProperty("mytrack.update-openapi") == "true") {
			Contracts.openApiFile.writeText(generated)
		}
		withClue("contracts/openapi/core-api.yaml 이 코드와 다릅니다. ./gradlew updateOpenApi 를 실행하세요.") {
			(Contracts.openApiFile.takeIf { it.exists() }?.readText() == generated) shouldBe true
		}
	}
}
