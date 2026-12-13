package com.bitflowvlsi.jetbrains

import com.sun.net.httpserver.HttpServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.net.InetSocketAddress
import java.nio.file.Files
import java.util.Base64

/** The client and the problem folder against a stub BitFlow: every route and response shape the actions rely on. */
class ClientTest {
    private val token = "bf_" + "t".repeat(43)
    private val vcd = "\$timescale 1ns \$end\n\$scope module tb \$end\n\$var reg 1 ! clk \$end\n\$upscope \$end\n\$enddefinitions \$end\n#0\n0!\n#5\n1!\n"
    private val b64 = Base64.getEncoder().encodeToString(vcd.toByteArray())
    private val log = mutableListOf<String>()
    private lateinit var server: HttpServer
    private lateinit var url: String

    @Before fun start() {
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            val path = ex.requestURI.toString()
            log += "${ex.requestMethod} $path ${ex.requestBody.readAllBytes().toString(Charsets.UTF_8)}"
            val authed = ex.requestHeaders.getFirst("Authorization") == "Bearer $token"
            val (status, json) = when {
                path == "/api/problems" -> 200 to """{"problems":[{"slug":"the-first-wire","title":"The First Wire","difficulty":"Easy","category":"Basics","problemType":"design"}]}"""
                path == "/api/problems/the-first-wire" -> 200 to """{"problem":{"slug":"the-first-wire","title":"The First Wire","problemType":"design","statement":"Connect in to out.","starterCode":"module w(input in, output out);\nendmodule\n","publicTestbench":"module tb; endmodule\n"}}"""
                !authed -> 401 to """{"error":"Sign in."}"""
                path == "/api/simulate" -> 200 to """{"success":false,"status":"compile_error","stdout":"design.v:3: syntax error\n","stderr":"","waveform":{"available":true,"vcd_base64":"$b64"}}"""
                path == "/api/problems/the-first-wire/submit" -> 200 to """{"submission":{"accepted":false,"passed":1,"total":2,"xpEarned":0,"verdicts":[{"description":"in=0","passed":true},{"description":"in=1","passed":false,"error":"out stayed 0"}]}}"""
                path == "/api/formal" -> 200 to """{"status":"failed","failed":{"file":"design.v","line":4,"step":5},"covers":[],"vcd_base64":"$b64"}"""
                path == "/api/daily" -> 200 to """{"streak":4,"freezes":1,"claimedToday":false,"bonusXp":50,"problem":{"slug":"rr-arbiter","title":"Round-Robin Arbiter"}}"""
                path == "/api/review?count=1" -> 200 to """{"dueCount":3,"seen":5,"total":40}"""
                path == "/api/leagues" -> 200 to """{"playing":true,"tierName":"Silicon","endsAt":"","rows":[{"rank":1,"you":false,"xp":300},{"rank":2,"you":true,"xp":120}]}"""
                else -> 404 to "{}"
            }
            val bytes = json.toByteArray()
            ex.responseHeaders.add("Content-Type", "application/json")
            ex.sendResponseHeaders(status, bytes.size.toLong())
            ex.responseBody.use { it.write(bytes) }
        }
        server.start()
        url = "http://127.0.0.1:${server.address.port}"
    }

    @After fun stop() = server.stop(0)

    @Test fun opensAProblemAsTheCliDoes() {
        val c = BitflowClient(url, token)
        assertEquals("the-first-wire", c.problems().single().slug)
        val root = Files.createTempDirectory("bitflow-jb")
        val here = ProblemFolder.write(root, c.problem("the-first-wire"))
        assertEquals("the-first-wire\ndesign\n", Files.readString(here.dir.resolve(".bitflow-problem")))
        assertEquals(here.design, here.main)
        assertTrue(Files.readString(here.testbench).startsWith("module tb"))
        assertTrue(Files.readString(here.dir.resolve("README.md")).contains("Connect in to out."))
        Files.writeString(here.design, "mine")
        ProblemFolder.write(root, c.problem("the-first-wire"))
        assertEquals("mine", Files.readString(here.design))   // an existing folder is never overwritten
        assertEquals(here, ProblemFolder.find(here.design))
        assertEquals(here.testbench, ProblemFolder.testbenchNextTo(here.design))
    }

    @Test fun simulatesSubmitsProvesAndReadsToday() {
        val c = BitflowClient(url, token)
        val sim = c.simulate("module w; endmodule", "module tb; endmodule")
        assertEquals("compile_error", sim.status)
        assertEquals(vcd, sim.vcd)
        assertEquals(listOf(Diagnostic("design.v", 3, "syntax error", true)), ProblemFolder.diagnostics(sim.log))

        val s = c.submit("the-first-wire", "module w; endmodule", null)
        assertFalse(s.accepted)
        assertEquals("out stayed 0", s.verdicts[1].error)
        assertTrue(log.any { it.startsWith("POST /api/problems/the-first-wire/submit") && it.contains("designCode") && !it.contains("testbenchCode") })

        val f = c.formal("module w; endmodule", null, "prove")
        assertEquals("failed", f.status)
        assertEquals(4, f.failedLine)
        assertEquals(5, f.failedStep)
        assertEquals(vcd, f.vcd)
        assertTrue(log.any { it.startsWith("POST /api/formal") && it.contains("\"mode\":\"prove\"") })

        val t = c.today()
        assertEquals(4, t.streak)
        assertEquals("Round-Robin Arbiter", t.dailyTitle)
        assertEquals(3, t.dueCards)
        assertEquals(League("Silicon", 2, 2, 120), t.league)
    }

    @Test fun aWrongTokenIsRefusedWithTheReason() {
        try {
            BitflowClient(url, "bf_" + "x".repeat(43)).simulate("a", "b")
            fail("expected a 401")
        } catch (e: BitflowException) {
            assertEquals(401, e.status)
            assertTrue(e.message!!.contains("scope"))
        }
    }

    @Test fun readsVerilatorAndIverilogLines() {
        val d = ProblemFolder.diagnostics("%Warning-WIDTHTRUNC: tb.v:5:3: Operator ASSIGN expects 1 bits\nrandom line\ndesign.v:9: warning: implicit wire")
        assertEquals(listOf(Diagnostic("tb.v", 5, "Operator ASSIGN expects 1 bits", false), Diagnostic("design.v", 9, "warning: implicit wire", false)), d)
        assertNull(ProblemFolder.find(Files.createTempDirectory("not-a-problem").resolve("x.v")))
    }
}
