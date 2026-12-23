package dev.mytrack.core.transfer

import dev.mytrack.core.user.userId
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.JsonNode

/** 파일에 나온 개수. */
data class ImportResponse(val projects: Int, val issues: Int, val tags: Int)

@RestController
@RequestMapping("/api/v1")
class TransferController(private val transfer: TransferService) {

	@GetMapping("/export")
	fun export(@AuthenticationPrincipal jwt: Jwt): ExportFile = transfer.export(jwt.userId)

	/** 본문은 [ExportFile] 이나 [PrototypeFile] 입니다. */
	@PostMapping("/import")
	fun import(@AuthenticationPrincipal jwt: Jwt, @RequestBody body: JsonNode): ImportResponse =
		transfer.import(jwt.userId, body)
}
