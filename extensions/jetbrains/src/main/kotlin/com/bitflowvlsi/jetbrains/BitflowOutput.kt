package com.bitflowvlsi.jetbrains

import com.intellij.execution.filters.OpenFileHyperlinkInfo
import com.intellij.execution.filters.TextConsoleBuilderFactory
import com.intellij.execution.ui.ConsoleView
import com.intellij.execution.ui.ConsoleViewContentType
import com.intellij.openapi.Disposable
import com.intellij.openapi.components.Service
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.wm.ToolWindowManager
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.content.ContentFactory
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import java.nio.charset.StandardCharsets
import java.nio.file.Path
import java.util.Base64
import javax.swing.JComponent
import javax.swing.SwingConstants

/** The BitFlow tool window's two tabs: Output (logs with clickable file:line) and Waveform (the site's renderer in JCEF). */
@Service(Service.Level.PROJECT)
class BitflowOutput(private val project: Project) : Disposable {
    val console: ConsoleView by lazy {
        TextConsoleBuilderFactory.getInstance().createBuilder(project).console.also { Disposer.register(this, it) }
    }
    private val browser: JBCefBrowser? by lazy {
        if (JBCefApp.isSupported()) JBCefBrowser.createBuilder().build().also { Disposer.register(this, it) } else null
    }

    fun waveComponent(): JComponent = browser?.component
        ?: JBLabel("Waveforms need JCEF, which this IDE runtime doesn't have.", SwingConstants.CENTER)

    /** On the UI thread: a log with compiler messages linked to their lines in dir. */
    fun showLog(title: String, log: String, dir: Path?) {
        console.clear()
        console.print("$title\n\n", ConsoleViewContentType.SYSTEM_OUTPUT)
        val byLine = ProblemFolder.diagnostics(log).associateBy { "${it.file}:${it.line}" }
        for (line in log.lines()) {
            val d = byLine.entries.firstOrNull { line.contains(it.key) }?.value
            val file = d?.let { dir?.resolve(it.file)?.let { p -> LocalFileSystem.getInstance().refreshAndFindFileByNioFile(p) } }
            if (d != null && file != null) {
                console.printHyperlink(line, OpenFileHyperlinkInfo(project, file, d.line - 1))
                console.print("\n", ConsoleViewContentType.NORMAL_OUTPUT)
            } else {
                console.print("$line\n", if (d?.error == true) ConsoleViewContentType.ERROR_OUTPUT else ConsoleViewContentType.NORMAL_OUTPUT)
            }
        }
        reveal("Output")
    }

    /** On the UI thread: a VCD drawn by bitflow_frontend/lib/waveform-svg.ts (bundled as web/wave.js). */
    fun showWave(vcd: String) {
        val b = browser ?: return reveal("Waveform")
        b.loadHTML(waveHtml(vcd, JBColor.isBright()))
        reveal("Waveform")
    }

    private fun reveal(tab: String) {
        val window = ToolWindowManager.getInstance(project).getToolWindow("BitFlow") ?: return
        window.show {
            window.contentManager.findContent(tab)?.let { window.contentManager.setSelectedContent(it) }
        }
    }

    override fun dispose() = Unit

    companion object {
        private val WAVE_JS: String by lazy {
            BitflowOutput::class.java.getResourceAsStream("/web/wave.js")!!.use { String(it.readAllBytes(), StandardCharsets.UTF_8) }
        }

        /** The VCD goes in as base64, so nothing in it can break out of the script. */
        fun waveHtml(vcd: String, light: Boolean): String {
            val b64 = Base64.getEncoder().encodeToString(vcd.toByteArray(StandardCharsets.UTF_8))
            val bg = if (light) "#ffffff" else "#0b0f0c"
            return "<!doctype html><html><head><meta charset=\"utf-8\"><style>body{margin:0;padding:8px;background:$bg;" +
                "font:12px sans-serif;color:#888}svg{max-width:none}</style></head><body><div id=\"wave\"></div><p id=\"note\"></p>" +
                "<script>" + WAVE_JS + "</script><script>bitflowWave(\"$b64\", $light)</script></body></html>"
        }
    }
}

class BitflowToolWindowFactory : com.intellij.openapi.wm.ToolWindowFactory, com.intellij.openapi.project.DumbAware {
    override fun createToolWindowContent(project: Project, toolWindow: com.intellij.openapi.wm.ToolWindow) {
        val out = project.getService(BitflowOutput::class.java)
        val factory = ContentFactory.getInstance()
        toolWindow.contentManager.addContent(factory.createContent(out.console.component, "Output", false))
        toolWindow.contentManager.addContent(factory.createContent(out.waveComponent(), "Waveform", false))
    }
}
