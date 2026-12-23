package dev.mytrack.core.issue

import io.kotest.matchers.comparables.shouldBeLessThan
import io.kotest.matchers.ints.shouldBeLessThanOrEqual
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import kotlin.random.Random

class BoardRankTests {

	@Test
	fun `빈 칸은 가운데에서 시작하고 앞뒤로 붙여도 길어지지 않는다`() {
		BoardRank.after(null) shouldBe "i00000"
		BoardRank.after("i00000") shouldBe "i00001"
		BoardRank.after("i0000zi") shouldBe "i00010"
		BoardRank.before(null) shouldBe "i00000"
		BoardRank.before("i00000") shouldBe "hzzzzz"
	}

	@Test
	fun `사이에 자리가 없으면 한 자리 길어진다`() {
		BoardRank.between("i00000", "i00002") shouldBe "i00001"
		BoardRank.between("i00000", "i00001") shouldBe "i00000i"
		BoardRank.between("i0000z", "i00010") shouldBe "i0000zi"
	}

	@Test
	fun `가장 앞 값보다 더 앞에도 넣을 수 있다`() {
		var first = "000002"
		repeat(100) {
			val next = BoardRank.before(first)
			next shouldBeLessThan first
			first = next
		}
	}

	@Test
	fun `아무 데나 많이 끼워 넣어도 순서가 유지된다`() {
		val random = Random(1)
		val ranks = mutableListOf(BoardRank.FIRST)
		repeat(5_000) {
			// 앞쪽 몇 칸에 몰아서 끼워 넣습니다.
			val index = random.nextInt(minOf(ranks.size, 5) + 1)
			val rank = when (index) {
				0 -> BoardRank.before(ranks.first())
				ranks.size -> BoardRank.after(ranks.last())
				else -> BoardRank.between(ranks[index - 1], ranks[index])
			}
			ranks.add(index, rank)
		}
		ranks.zipWithNext().forEach { (a, b) -> a shouldBeLessThan b }
	}

	@Test
	fun `같은 틈에 계속 넣어도 다섯 번에 한 자리 정도만 길어진다`() {
		var upper = "i00001"
		repeat(100) { upper = BoardRank.between("i00000", upper) }
		upper.length shouldBeLessThanOrEqual 30
	}
}
