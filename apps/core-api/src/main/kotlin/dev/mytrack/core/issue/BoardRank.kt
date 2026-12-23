package dev.mytrack.core.issue

import java.math.BigInteger

/**
 * 보드 칸 안 순서를 나타내는 LexoRank 방식 문자열.
 *
 * 36진수 소수의 소수점 아래 자리로 봅니다. 같은 칸에서 값이 모두 다르면 문자열 순서와 값 순서가 같습니다.
 * 맨 앞과 맨 뒤는 앞 6자리만 하나씩 옮겨 길이가 늘지 않고, 사이에 끼울 자리가 없을 때만 한 자리씩 길어집니다.
 */
object BoardRank {

	private const val RADIX = 36
	private const val HEAD = 6
	private const val MAX_HEAD = 2_176_782_335L // zzzzzz

	/** 빈 칸의 첫 순서. 앞뒤로 같은 만큼 여유가 있습니다. */
	const val FIRST = "i00000"

	/** [last] 뒤. 칸이 비었으면 [FIRST]. */
	fun after(last: String?): String {
		if (last == null) return FIRST
		val head = head(last)
		check(head < MAX_HEAD) { "보드 순서를 더 늘릴 수 없습니다." }
		return format(BigInteger.valueOf(head + 1), HEAD)
	}

	/** [first] 앞. 칸이 비었으면 [FIRST]. */
	fun before(first: String?): String {
		if (first == null) return FIRST
		val head = head(first)
		return if (head > 1) format(BigInteger.valueOf(head - 1), HEAD) else between("0", first)
	}

	fun between(lower: String, upper: String): String {
		require(lower < upper) { "$lower < $upper 이어야 합니다." }
		var length = maxOf(lower.length, upper.length, HEAD)
		while (true) {
			val low = value(lower, length)
			val middle = (low + value(upper, length)).shiftRight(1)
			if (middle > low) return format(middle, length)
			length++
		}
	}

	private fun head(rank: String) = rank.take(HEAD).toLong(RADIX)

	private fun value(rank: String, length: Int) = BigInteger(rank.padEnd(length, '0'), RADIX)

	private fun format(value: BigInteger, length: Int) = value.toString(RADIX).padStart(length, '0')
}
