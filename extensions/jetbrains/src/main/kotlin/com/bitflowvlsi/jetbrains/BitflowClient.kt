package com.bitflowvlsi.jetbrains

import com.google.gson.Gson
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration
import java.util.Base64

class BitflowException(message: String, val status: Int = 0) : Exception(message)

data class ProblemSummary(val slug: String, val title: String, val difficulty: String, val problemType: String)
data class Problem(val slug: String, val title: String, val problemType: String, val statement: String,
                   val starterCode: String, val publicTestbench: String?, val testbenchSkeleton: String?)
data class SimResult(val success: Boolean, val status: String, val log: String, val vcd: String?)
data class Verdict(val description: String, val passed: Boolean, val error: String?)
data class Submission(val accepted: Boolean, val passed: Int, val total: Int, val xpEarned: Int, val verdicts: List<Verdict>, val errorMessage: String?)
data class FormalResult(val status: String, val error: String?, val failedLine: Int?, val failedStep: Int?, val vcd: String?)
data class League(val tierName: String, val rank: Int, val of: Int, val xp: Int)
data class Today(val streak: Int, val dailySlug: String?, val dailyTitle: String?, val claimedToday: Boolean, val bonusXp: Int,
                 val dueCards: Int?, val league: League?)

private fun JsonObject.str(k: String): String? = get(k)?.takeIf { it.isJsonPrimitive }?.asString
private fun JsonObject.int(k: String): Int? = get(k)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isNumber }?.asInt
private fun JsonObject.bool(k: String): Boolean = get(k)?.takeIf { it.isJsonPrimitive }?.asBoolean ?: false
private fun JsonObject.obj(k: String): JsonObject? = get(k)?.takeIf { it.isJsonObject }?.asJsonObject
private fun JsonElement.objects(): List<JsonObject> = if (isJsonArray) asJsonArray.filter { it.isJsonObject }.map { it.asJsonObject } else emptyList()
private fun unbase64(b64: String?): String? = b64?.takeIf { it.isNotEmpty() }?.let { String(Base64.getDecoder().decode(it), StandardCharsets.UTF_8) }
private fun enc(s: String) = URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20")

/** The calls cli/api.mjs makes, for the IDE: the same routes, the same personal access token. */
class BitflowClient(origin: String, private val token: String?) {
    private val base = origin.trimEnd('/')
    private val http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).followRedirects(HttpClient.Redirect.NORMAL).build()
    private val gson = Gson()

    private fun call(method: String, path: String, body: Map<String, Any?>? = null): JsonObject {
        val req = HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofMinutes(5)).header("User-Agent", "bitflow-jetbrains")
        if (token != null) req.header("Authorization", "Bearer $token")
        if (body != null) req.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(gson.toJson(body)))
        else req.method(method, HttpRequest.BodyPublishers.noBody())
        val res = http.send(req.build(), HttpResponse.BodyHandlers.ofString())
        val data = runCatching { JsonParser.parseString(res.body()).asJsonObject }.getOrNull() ?: JsonObject()
        if (res.statusCode() !in 200..299) {
            val why = data.str("error") ?: data.str("detail") ?: "HTTP ${res.statusCode()}"
            throw BitflowException(if (res.statusCode() == 401) "$why Check your token and that it has the scope this needs." else why, res.statusCode())
        }
        return data
    }

    fun problems(): List<ProblemSummary> = (call("GET", "/api/problems").get("problems") ?: JsonObject()).objects().map {
        ProblemSummary(it.str("slug") ?: "", it.str("title") ?: "", it.str("difficulty") ?: "", it.str("problemType") ?: "design")
    }

    fun problem(slug: String): Problem {
        val p = call("GET", "/api/problems/${enc(slug)}").obj("problem") ?: throw BitflowException("No problem called $slug.")
        return Problem(p.str("slug") ?: slug, p.str("title") ?: slug, p.str("problemType") ?: "design", p.str("statement") ?: "",
            p.str("starterCode") ?: "", p.str("publicTestbench"), p.str("testbenchSkeleton"))
    }

    fun simulate(design: String, testbench: String): SimResult {
        val r = call("POST", "/api/simulate", mapOf("design_v" to design, "testbench_v" to testbench))
        val log = listOfNotNull(r.str("stdout"), r.str("stderr")).filter { it.isNotBlank() }.joinToString("\n")
        return SimResult(r.bool("success"), r.str("status") ?: "", log, unbase64(r.obj("waveform")?.str("vcd_base64")))
    }

    fun submit(slug: String, design: String, testbench: String?): Submission {
        val s = call("POST", "/api/problems/${enc(slug)}/submit", mapOf("designCode" to design, "testbenchCode" to testbench)).obj("submission")
            ?: throw BitflowException("The server didn't grade it.")
        val verdicts = (s.get("verdicts") ?: JsonObject()).objects().map { Verdict(it.str("description") ?: "", it.bool("passed"), it.str("error")) }
        return Submission(s.bool("accepted"), s.int("passed") ?: 0, s.int("total") ?: 0, s.int("xpEarned") ?: 0, verdicts, s.str("errorMessage"))
    }

    fun formal(design: String, harness: String?, mode: String = "bmc", depth: Int = 20): FormalResult {
        val r = call("POST", "/api/formal", mapOf("designCode" to design, "harnessCode" to harness, "mode" to mode, "depth" to depth))
        val failed = r.obj("failed")
        return FormalResult(r.str("status") ?: "error", r.str("error"), failed?.int("line"), failed?.int("step"), unbase64(r.str("vcd_base64")))
    }

    fun today(): Today {
        val daily = call("GET", "/api/daily")
        val review = runCatching { call("GET", "/api/review?count=1") }.getOrNull()
        val leagues = runCatching { call("GET", "/api/leagues") }.getOrNull()
        val rows = leagues?.get("rows")?.objects().orEmpty()
        val me = if (leagues?.bool("playing") == true) rows.firstOrNull { it.bool("you") } else null
        val problem = daily.obj("problem")
        return Today(daily.int("streak") ?: 0, problem?.str("slug"), problem?.str("title"), daily.bool("claimedToday"), daily.int("bonusXp") ?: 0,
            review?.int("dueCount"), me?.let { League(leagues!!.str("tierName") ?: "", it.int("rank") ?: 0, rows.size, it.int("xp") ?: 0) })
    }
}
