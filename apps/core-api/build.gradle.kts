plugins {
	kotlin("jvm") version "2.4.21"
	kotlin("plugin.spring") version "2.4.21"
	kotlin("plugin.jpa") version "2.4.21"
	id("org.springframework.boot") version "4.1.4"
	id("io.spring.dependency-management") version "1.1.7"
	id("org.jetbrains.kotlinx.kover") version "0.9.11"
}

group = "dev.mytrack"
version = "0.0.1-SNAPSHOT"

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(25)
	}
}

// Spring Boot 4.1 의 기본 Kotlin(2.3) 대신 플러그인과 같은 버전을 씁니다.
extra["kotlin.version"] = "2.4.21"

repositories {
	mavenCentral()
}

dependencies {
	implementation("org.springframework.boot:spring-boot-starter-actuator")
	implementation("org.springframework.boot:spring-boot-starter-data-jpa")
	implementation("org.springframework.boot:spring-boot-starter-flyway")
	implementation("org.springframework.boot:spring-boot-starter-security")
	implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
	implementation("org.springframework.boot:spring-boot-starter-validation")
	implementation("org.springframework.boot:spring-boot-starter-webmvc")
	implementation("org.flywaydb:flyway-database-postgresql")
	implementation("org.bouncycastle:bcprov-jdk18on:1.87") // Argon2
	implementation("org.jetbrains.kotlin:kotlin-reflect")
	implementation("tools.jackson.module:jackson-module-kotlin")
	runtimeOnly("org.postgresql:postgresql")
	testImplementation("org.springframework.boot:spring-boot-starter-actuator-test")
	testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
	testImplementation("org.jetbrains.kotlin:kotlin-test-junit5")
	testImplementation("io.kotest:kotest-assertions-core:6.3.0")
	testImplementation("org.testcontainers:testcontainers-postgresql")
	testImplementation("org.springdoc:springdoc-openapi-starter-webmvc-api:3.3.0") // 명세 생성은 테스트에서만
	testImplementation("com.networknt:json-schema-validator:3.0.9")
	testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

kotlin {
	compilerOptions {
		freeCompilerArgs.addAll("-Xjsr305=strict")
	}
}

tasks.withType<Test> {
	useJUnitPlatform()
	// 테스트 DB 도 로컬·서버와 같은 초기화 스크립트를 씁니다.
	val initSql = rootDir.resolve("../../infra/db/init.sql")
	inputs.file(initSql).withPathSensitivity(PathSensitivity.NONE)
	systemProperty("mytrack.init-sql", initSql.path)
	// 실제 응답과 이벤트가 계약과 같은지도 검사합니다.
	val contracts = rootDir.resolve("../../contracts")
	inputs.dir(contracts).withPathSensitivity(PathSensitivity.RELATIVE)
	systemProperty("mytrack.contracts", contracts.path)
}

kover {
	reports {
		verify {
			rule { minBound(90) } // 줄 커버리지 %
		}
	}
}

// 코드에서 contracts/openapi/core-api.yaml 을 다시 만듭니다.
tasks.register<Test>("updateOpenApi") {
	group = "documentation"
	testClassesDirs = sourceSets.test.get().output.classesDirs
	classpath = sourceSets.test.get().runtimeClasspath
	filter { includeTestsMatching("*OpenApiTests") }
	systemProperty("mytrack.update-openapi", "true")
	outputs.upToDateWhen { false }
}

tasks.bootRun {
	// 로컬 전용 기본값(application-local.yaml)을 씁니다.
	systemProperty("spring.profiles.active", "local")
}
