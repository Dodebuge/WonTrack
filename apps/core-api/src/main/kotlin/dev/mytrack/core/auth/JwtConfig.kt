package dev.mytrack.core.auth

import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.KeyUse
import com.nimbusds.jose.jwk.RSAKey
import com.nimbusds.jose.jwk.source.ImmutableJWKSet
import org.slf4j.LoggerFactory
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtValidators
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.interfaces.RSAPrivateCrtKey
import java.security.interfaces.RSAPublicKey
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.RSAPublicKeySpec
import java.util.Base64

@Configuration
class JwtConfig {

	private val log = LoggerFactory.getLogger(javaClass)

	@Bean
	fun signingKey(properties: AuthProperties): RSAKey {
		val privateKey = if (properties.privateKey.isBlank()) {
			log.warn("MYTRACK_JWT_PRIVATE_KEY 가 없어 임시 서명 키를 씁니다. 다시 시작하면 기존 액세스 토큰은 무효가 됩니다.")
			KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair().private as RSAPrivateCrtKey
		} else {
			parsePkcs8(properties.privateKey)
		}
		val publicKey = KeyFactory.getInstance("RSA")
			.generatePublic(RSAPublicKeySpec(privateKey.modulus, privateKey.publicExponent)) as RSAPublicKey
		return RSAKey.Builder(publicKey)
			.privateKey(privateKey)
			.keyUse(KeyUse.SIGNATURE)
			.algorithm(JWSAlgorithm.RS256)
			.keyIDFromThumbprint()
			.build()
	}

	@Bean
	fun jwtEncoder(signingKey: RSAKey): JwtEncoder = NimbusJwtEncoder(ImmutableJWKSet(JWKSet(signingKey)))

	@Bean
	fun jwtDecoder(signingKey: RSAKey, properties: AuthProperties): JwtDecoder =
		NimbusJwtDecoder.withPublicKey(signingKey.toRSAPublicKey()).build().apply {
			setJwtValidator(JwtValidators.createDefaultWithIssuer(properties.issuer))
		}
}

/** .env 에 한 줄로 넣은 PEM(`\n` 글자 포함)도 받습니다. */
internal fun parsePkcs8(pem: String): RSAPrivateCrtKey {
	val base64 = pem
		.replace("\\n", "")
		.replace(Regex("-----(BEGIN|END) PRIVATE KEY-----"), "")
		.replace(Regex("\\s"), "")
	return KeyFactory.getInstance("RSA")
		.generatePrivate(PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64))) as RSAPrivateCrtKey
}
