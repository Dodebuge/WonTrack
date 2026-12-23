package dev.mytrack.core.auth

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import java.security.KeyPairGenerator
import java.util.Base64

class SigningKeyTests {

	private val key = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair().private
	private val body = Base64.getMimeEncoder(64, "\n".toByteArray()).encodeToString(key.encoded)
	private val pem = "-----BEGIN PRIVATE KEY-----\n$body\n-----END PRIVATE KEY-----\n"

	@Test
	fun `여러 줄 PEM 과 한 줄로 바꾼 PEM 을 모두 읽는다`() {
		parsePkcs8(pem) shouldBe key
		parsePkcs8(pem.replace("\n", "\\n")) shouldBe key
	}
}
