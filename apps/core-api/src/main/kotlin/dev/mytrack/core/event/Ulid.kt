package dev.mytrack.core.event

import java.math.BigInteger
import java.security.SecureRandom
import java.time.Instant

private const val ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
private const val RANDOM_BITS = 80
private val MAX_RANDOM = BigInteger.ONE.shiftLeft(RANDOM_BITS) - BigInteger.ONE

/** 만든 순서대로 커지는 ULID. 같은 밀리초이거나 시계가 뒤로 가면 직전 값에 1을 더합니다. */
class UlidGenerator(private val random: SecureRandom = SecureRandom()) {

	private var lastMillis = -1L
	private var lastRandom = BigInteger.ZERO

	@Synchronized
	fun next(now: Instant): String {
		val millis = now.toEpochMilli()
		if (millis > lastMillis) {
			lastMillis = millis
			lastRandom = BigInteger(RANDOM_BITS, random)
		} else if (lastRandom < MAX_RANDOM) {
			lastRandom += BigInteger.ONE
		} else {
			lastMillis++
			lastRandom = BigInteger.ZERO
		}
		return encode(BigInteger.valueOf(lastMillis).shiftLeft(RANDOM_BITS) + lastRandom)
	}

	private fun encode(value: BigInteger): String =
		(25 downTo 0).map { ALPHABET[value.shiftRight(it * 5).toInt() and 31] }.joinToString("")
}
