package dev.mytrack.core.contract

import com.networknt.schema.Schema
import com.networknt.schema.SchemaRegistry
import com.networknt.schema.SpecificationVersion
import tools.jackson.databind.JsonNode
import tools.jackson.dataformat.yaml.YAMLMapper
import java.io.File

/** 저장소의 contracts/ 폴더. 실제 응답과 이벤트가 여기 적힌 형식과 같은지 검사합니다. */
object Contracts {

	private val dir = File(System.getProperty("mytrack.contracts"))
	val openApiFile = dir.resolve("openapi/core-api.yaml")

	private val registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12)
	private val openApi: JsonNode by lazy { YAMLMapper().readTree(openApiFile) }
	private val eventSchema: Schema by lazy {
		registry.getSchema(YAMLMapper().readTree(dir.resolve("events/events.v1.schema.json")))
	}
	private val responseSchemas = java.util.concurrent.ConcurrentHashMap<String, Schema>()

	fun eventProblems(event: JsonNode): List<String> = problems(eventSchema, event)

	/** 명세에 없는 경로, 상태 코드, 필드도 문제로 봅니다. */
	fun responseProblems(method: String, path: String, status: Int, body: JsonNode?): List<String> {
		val responses = openApi.path("paths").path(path).path(method.lowercase()).path("responses")
		val response = responses.get("$status") ?: responses.get("default")?.takeIf { status >= 400 }
			?: return listOf("명세에 $method $path $status 응답이 없습니다.")
		val schema = response.path("content").values().firstOrNull()?.get("schema")
			?: return if (body == null) emptyList() else listOf("명세에는 본문이 없습니다.")
		if (body == null) return listOf("본문이 없습니다.")
		return problems(responseSchemas.computeIfAbsent("$method $path $status") { compile(schema) }, body)
	}

	private fun compile(schema: JsonNode): Schema {
		// 응답 스키마가 #/components 를 가리키므로 명세의 components 를 함께 담습니다.
		val root = YAMLMapper().createObjectNode()
		root.set("components", closeObjects(openApi.get("components").deepCopy()))
		root.set("allOf", YAMLMapper().createArrayNode().add(schema))
		return registry.getSchema(root)
	}

	/** 명세에 적히지 않은 필드가 응답에 섞이면 드러나게 합니다. */
	private fun closeObjects(components: JsonNode): JsonNode {
		components.get("schemas").values().filterIsInstance<tools.jackson.databind.node.ObjectNode>()
			.filter { it.has("properties") }.forEach { it.put("additionalProperties", false) }
		return components
	}

	private fun problems(schema: Schema, node: JsonNode): List<String> =
		schema.validate(node) { context -> context.executionConfig { it.formatAssertionsEnabled(true) } }
			.map { "${it.instanceLocation}: ${it.message}" }
}
