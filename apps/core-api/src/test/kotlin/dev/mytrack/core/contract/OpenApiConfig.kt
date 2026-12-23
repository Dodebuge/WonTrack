package dev.mytrack.core.contract

import dev.mytrack.core.common.FieldProblem
import dev.mytrack.core.transfer.ExportFile
import dev.mytrack.core.transfer.PrototypeFile
import io.swagger.v3.core.converter.AnnotatedType
import io.swagger.v3.core.converter.ModelConverter
import io.swagger.v3.core.converter.ModelConverterContext
import io.swagger.v3.core.converter.ModelConverters
import io.swagger.v3.oas.models.OpenAPI
import io.swagger.v3.oas.models.info.Info
import io.swagger.v3.oas.models.media.Content
import io.swagger.v3.oas.models.media.MediaType
import io.swagger.v3.oas.models.media.Schema
import io.swagger.v3.oas.models.responses.ApiResponse
import io.swagger.v3.oas.models.security.SecurityRequirement
import io.swagger.v3.oas.models.security.SecurityScheme
import org.springdoc.core.customizers.OpenApiCustomizer
import org.springdoc.core.customizers.OperationCustomizer
import org.springdoc.core.utils.SpringDocUtils
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.security.oauth2.jwt.Jwt
import tools.jackson.databind.JavaType
import java.util.Optional
import java.util.concurrent.ConcurrentHashMap
import kotlin.reflect.KClass
import kotlin.reflect.full.memberProperties

private val PUBLIC_PATHS = setOf(
	"/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout", "/api/.well-known/jwks.json",
)

/** RFC 9457 오류. 문서용 모양입니다. */
@Suppress("unused")
private class Problem(
	val title: String,
	val status: Int,
	val detail: String,
	val instance: String,
	/** 입력값 오류에만 있습니다. */
	val errors: List<FieldProblem>?,
)

/** 명세는 개발할 때만 필요해 서버에는 넣지 않고 테스트에서 만듭니다. */
@TestConfiguration(proxyBeanMethods = false)
class OpenApiConfig {

	init {
		// 로그인한 사용자는 파라미터가 아니라 Authorization 헤더에서 옵니다.
		SpringDocUtils.getConfig().addRequestWrapperToIgnore(Jwt::class.java)
	}

	/** 메서드 이름만 쓰면 겹칠 때 create_1 처럼 되어, API 를 더할 때 다른 이름까지 바뀔 수 있습니다. */
	@Bean
	fun stableNames() = OperationCustomizer { operation, handler ->
		val group = handler.beanType.simpleName.removeSuffix("Controller").lowercase()
		operation.tags(listOf(group)).operationId("${group}_${handler.method.name}")
	}

	@Bean
	fun openApi(): OpenAPI = OpenAPI().info(Info().title("MyTrack core-api").version("v1"))

	@Bean
	fun kotlinClasses() = KotlinClasses()

	@Bean
	fun commonRules(kotlinClasses: KotlinClasses) = OpenApiCustomizer { api ->
		for (type in listOf(Problem::class, ExportFile::class, PrototypeFile::class)) {
			ModelConverters.getInstance(true).readAll(type.java).forEach(api.components::addSchemas)
		}
		api.components.addSecuritySchemes(
			"bearer", SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT"),
		)
		api.servers = null
		api.paths.forEach { (path, item) ->
			for (operation in item.readOperations()) {
				if (path !in PUBLIC_PATHS) operation.addSecurityItem(SecurityRequirement().addList("bearer"))
				operation.responses.addApiResponse("default", problemResponse())
			}
		}
		api.paths.getValue("/api/v1/import").post.requestBody.content.getValue("application/json").schema =
			Schema<Any>().anyOf(listOf(ref("ExportFile"), ref("PrototypeFile")))
		api.components.schemas.remove("JsonNode")
		kotlinClasses.applyNullability(api.components.schemas)
	}

	private fun problemResponse() = ApiResponse().description("오류 (RFC 9457)")
		.content(Content().addMediaType("application/problem+json", MediaType().schema(ref("Problem"))))

	private fun ref(name: String): Schema<*> = Schema<Any>().`$ref`("#/components/schemas/$name")
}

/** 명세에 나온 코틀린 클래스를 이름으로 모읍니다. */
class KotlinClasses : ModelConverter {

	private val found = ConcurrentHashMap<String, KClass<*>>()

	override fun resolve(
		type: AnnotatedType,
		context: ModelConverterContext,
		chain: MutableIterator<ModelConverter>,
	): Schema<*>? {
		val rawClass = when (val javaType = type.type) {
			is Class<*> -> javaType
			is JavaType -> javaType.rawClass
			else -> null
		}
		if (rawClass != null && rawClass.name.startsWith("dev.mytrack.")) found[rawClass.simpleName] = rawClass.kotlin
		return if (chain.hasNext()) chain.next().resolve(type, context, chain) else null
	}

	/**
	 * 코틀린의 null 여부를 명세에 옮깁니다.
	 * 응답은 모든 필드가 늘 있으므로 전부 required 이고, 요청에서는 null 로 지울 수 있는 Optional 만 null 을 적습니다.
	 */
	fun applyNullability(schemas: Map<String, Schema<*>>) {
		for ((name, schema) in schemas) {
			val kotlinClass = checkNotNull(found[name]) { "$name 의 코틀린 클래스를 찾지 못했습니다." }
			val isRequest = name.endsWith("Request") || name == "BulkChanges" || name.startsWith("Prototype") || name == "Problem"
			for (property in kotlinClass.memberProperties) {
				val propertySchema = schema.properties?.get(property.name) ?: continue
				if (isRequest) {
					val nullable = property.returnType.classifier == Optional::class
					schema.properties[property.name] = withNull(propertySchema, nullable)
				} else {
					if (property.name !in schema.required.orEmpty()) schema.addRequiredItem(property.name)
					schema.properties[property.name] = withNull(propertySchema, property.returnType.isMarkedNullable)
				}
			}
		}
	}

	private fun withNull(schema: Schema<*>, nullable: Boolean): Schema<*> {
		// 다른 객체를 가리키는 값은 oneOf: [$ref, null] 로 나옵니다. 지금은 null 일 수 있는 객체가 없습니다.
		schema.oneOf?.singleOrNull { it.`$ref` != null }?.let {
			check(!nullable) { "null 일 수 있는 객체는 아직 다루지 않습니다: ${it.`$ref`}" }
			return it
		}
		val types = schema.types.orEmpty() - "null"
		if (types.isNotEmpty()) schema.types = LinkedHashSet(if (nullable) types + "null" else types)
		return schema
	}
}
