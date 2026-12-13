package com.bitflowvlsi.jetbrains

import java.nio.file.Files
import java.nio.file.Path

/** A compiler or lint message about one line of one file. */
data class Diagnostic(val file: String, val line: Int, val text: String, val error: Boolean)

/**
 * The folder a problem is solved in, the same one `bitflow open` (cli/bitflow.mjs), the VS Code extension and the Neovim
 * plugin make: design.v, tb.v (harness.v for formal problems), README.md and a .bitflow-problem marker ("slug\ntype\n").
 */
data class ProblemFolder(val slug: String, val type: String, val dir: Path) {
    val design: Path get() = dir.resolve("design.v")
    val testbench: Path get() = dir.resolve(if (type == "formal") "harness.v" else "tb.v")
    /** The file you write: design.v for design problems, the testbench (or harness) for the others. */
    val main: Path get() = if (type == "design") design else testbench

    companion object {
        const val MARK = ".bitflow-problem"
        private val VERILATOR = Regex("""^%(\w+)[\w-]*: ([\w.-]+\.s?v):(\d+):(\d+): (.+)$""")
        private val IVERILOG = Regex("""^([\w.-]+\.s?v):(\d+): (.+)$""")
        private val TESTBENCH = Regex("""^(tb\.s?v|.+_tb\.s?v|tb_.+\.s?v)$""")

        /** The problem folder a file is in, looking up through its parents, or null. */
        fun find(file: Path): ProblemFolder? {
            var dir: Path? = if (Files.isDirectory(file)) file else file.parent
            while (dir != null) {
                val mark = dir.resolve(MARK)
                if (Files.isRegularFile(mark)) {
                    val lines = Files.readAllLines(mark)
                    return ProblemFolder(lines.getOrNull(0)?.trim().orEmpty(), lines.getOrNull(1)?.trim()?.ifEmpty { null } ?: "design", dir)
                }
                dir = dir.parent
            }
            return null
        }

        /** Makes <root>/<slug>/ for a problem; an existing folder is left as it is, so nothing you wrote is lost. */
        fun write(root: Path, p: Problem): ProblemFolder {
            val here = ProblemFolder(p.slug, p.problemType, root.resolve(p.slug))
            if (Files.exists(here.design)) return here
            Files.createDirectories(here.dir)
            Files.writeString(here.dir.resolve(MARK), "${p.slug}\n${p.problemType}\n")
            Files.writeString(here.design, p.starterCode)
            // Testbench and formal problems give the design; you write tb.v (harness.v for formal), as on the website.
            val tb = if (p.problemType == "design") p.publicTestbench else p.testbenchSkeleton ?: p.publicTestbench
            if (tb != null) Files.writeString(here.testbench, tb)
            Files.writeString(here.dir.resolve("README.md"), "# ${p.title}\n\n${p.statement}\n")
            return here
        }

        /** A testbench beside a design that isn't in a problem folder: tb.v, *_tb.v or tb_*.v. */
        fun testbenchNextTo(design: Path): Path? = Files.list(design.parent).use { files ->
            files.filter { it != design && TESTBENCH.matches(it.fileName.toString()) }.sorted().findFirst().orElse(null)
        }

        /** iverilog ("design.v:3: syntax error") and Verilator ("%Warning-X: tb.v:5:3: ...") lines. */
        fun diagnostics(log: String): List<Diagnostic> = log.lineSequence().mapNotNull { line ->
            VERILATOR.find(line)?.destructured?.let { (sev, file, ln, _, text) -> Diagnostic(file, ln.toInt(), text, sev == "Error") }
                ?: IVERILOG.find(line)?.destructured?.let { (file, ln, text) -> Diagnostic(file, ln.toInt(), text, !text.startsWith("warning")) }
        }.toList()
    }
}
