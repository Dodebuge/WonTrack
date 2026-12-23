package dev.mytrack.core

import dev.mytrack.core.contract.OpenApiConfig
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.test.context.DynamicPropertyRegistrar
import org.testcontainers.postgresql.PostgreSQLContainer
import org.testcontainers.utility.MountableFile

const val ADMIN_EMAIL = "admin@example.com"
const val ADMIN_PASSWORD = "correct horse battery"

/** 실제 PostgreSQL 을 띄워 전체 앱을 검사하는 테스트에 붙입니다. 컨테이너와 앱은 테스트끼리 함께 씁니다. */
@Target(AnnotationTarget.CLASS)
@SpringBootTest(
	properties = [
		"mytrack.admin.email=Admin@Example.com",
		"mytrack.admin.password=$ADMIN_PASSWORD",
		"springdoc.writer-with-order-by-keys=true",
		"springdoc.default-produces-media-type=application/json",
		"springdoc.default-flat-param-object=true",
		"springdoc.override-with-generic-response=false",
	],
)
@AutoConfigureMockMvc
@Import(PostgresConfig::class, OpenApiConfig::class, TestApi::class)
annotation class IntegrationTest

/** infra/db/init.sql 로 초기화하고 앱처럼 `core` 사용자로 접속해, 권한 문제도 테스트에서 드러나게 합니다. */
@TestConfiguration(proxyBeanMethods = false)
class PostgresConfig {

	@Bean
	fun postgres(): PostgreSQLContainer =
		PostgreSQLContainer("postgres:18")
			.withDatabaseName("mytrack")
			.withEnv(
				mapOf(
					"CORE_DB_PASSWORD" to "core",
					"NOTIFIER_DB_PASSWORD" to "notifier",
					"STATS_DB_PASSWORD" to "stats",
				),
			)
			.withCopyFileToContainer(
				MountableFile.forHostPath(System.getProperty("mytrack.init-sql"), 0b110_100_100),
				"/docker-entrypoint-initdb.d/init.sql",
			)
			.also { it.start() } // 접속 주소는 시작한 뒤에야 정해집니다

	@Bean
	fun postgresProperties(postgres: PostgreSQLContainer) = DynamicPropertyRegistrar { registry ->
		registry.add("spring.datasource.url") { postgres.jdbcUrl }
		registry.add("spring.datasource.username") { "core" }
		registry.add("spring.datasource.password") { "core" }
	}
}
