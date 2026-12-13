package com.bitflowvlsi.jetbrains

import com.intellij.ide.BrowserUtil
import com.intellij.notification.NotificationAction
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.progress.ProcessCanceledException
import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.ProgressManager
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.Messages
import com.intellij.openapi.ui.popup.JBPopupFactory
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.vfs.VirtualFile
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths

private val HDL = Regex("""\.s?v$""", RegexOption.IGNORE_CASE)

internal fun tell(project: Project?, text: String, type: NotificationType = NotificationType.INFORMATION, vararg links: Pair<String, String>) {
    val n = NotificationGroupManager.getInstance().getNotificationGroup("BitFlow").createNotification(text, type)
    for ((label, path) in links) n.addAction(NotificationAction.createSimple(label) { BrowserUtil.browse(BitflowSettings.url + path) })
    n.notify(project)
}

/** Network and file work off the UI thread; a failure becomes a notification with the server's reason. */
internal fun background(project: Project, title: String, work: (ProgressIndicator) -> Unit) {
    ProgressManager.getInstance().run(object : Task.Backgroundable(project, title, true) {
        override fun run(indicator: ProgressIndicator) {
            try {
                if (BitflowSettings.token == null) return tell(project, "Sign in first: Tools | BitFlow | Sign In with a Token.", NotificationType.WARNING)
                work(indicator)
            } catch (e: ProcessCanceledException) {
                throw e
            } catch (e: Exception) {
                tell(project, e.message ?: e.toString(), NotificationType.ERROR)
            }
        }
    })
}

internal fun onUi(block: () -> Unit) = ApplicationManager.getApplication().invokeLater(block)
internal fun read(p: Path) = Files.readString(p)
internal fun output(project: Project) = project.getService(BitflowOutput::class.java)
private fun VirtualFile.local(): Path? = if (isInLocalFileSystem) Paths.get(path) else null

abstract class BitflowAction : AnAction(), DumbAware {
    override fun getActionUpdateThread() = ActionUpdateThread.BGT
}

/** Actions on the HDL file in front: enabled for .v and .sv files. */
abstract class FileAction : BitflowAction() {
    override fun update(e: AnActionEvent) {
        e.presentation.isEnabledAndVisible = e.project != null && e.getData(CommonDataKeys.VIRTUAL_FILE)?.let { HDL.containsMatchIn(it.name) } == true
    }
    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val file = e.getData(CommonDataKeys.VIRTUAL_FILE)?.local() ?: return
        FileDocumentManager.getInstance().saveAllDocuments()
        run(project, file)
    }
    abstract fun run(project: Project, file: Path)
}

class SignInAction : BitflowAction() {
    override fun actionPerformed(e: AnActionEvent) {
        val token = Messages.showPasswordDialog(e.project,
            "Make a token at ${BitflowSettings.url}/tokens with learn, simulate, submit and formal ticked, then paste it here.",
            "Sign In to BitFlow", null)?.trim() ?: return
        if (!BitflowSettings.TOKEN.matches(token)) return Messages.showErrorDialog(e.project, "That isn't a BitFlow token: they start with bf_ and are 46 characters long.", "BitFlow")
        ApplicationManager.getApplication().executeOnPooledThread {
            BitflowSettings.token = token
            tell(e.project, "Signed in. Tools | BitFlow | Open a Problem to start.")
        }
    }
}

class SignOutAction : BitflowAction() {
    override fun actionPerformed(e: AnActionEvent) {
        ApplicationManager.getApplication().executeOnPooledThread { BitflowSettings.token = null; tell(e.project, "Signed out of BitFlow.") }
    }
}

class OpenProblemAction : BitflowAction() {
    override fun update(e: AnActionEvent) { e.presentation.isEnabled = e.project?.basePath != null }
    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val root = project.basePath?.let { Paths.get(it) } ?: return
        background(project, "Listing BitFlow problems") {
            val list = BitflowSettings.client().problems()
            onUi {
                JBPopupFactory.getInstance().createPopupChooserBuilder(list.map { "${it.difficulty.padEnd(7)} ${it.title}" })
                    .setTitle("Open a BitFlow Problem").setNamerForFiltering { it }
                    .setItemChosenCallback { label -> open(project, root, list[list.indexOfFirst { "${it.difficulty.padEnd(7)} ${it.title}" == label }].slug) }
                    .createPopup().showCenteredInCurrentWindow(project)
            }
        }
    }

    companion object {
        fun open(project: Project, root: Path, slug: String) = background(project, "Opening $slug") {
            val here = ProblemFolder.write(root, BitflowSettings.client().problem(slug))
            val main = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(here.main)
            onUi { main?.let { FileEditorManager.getInstance(project).openFile(it, true) } }
            tell(project, "Opened $slug. README.md has the statement.")
        }
    }
}

class SimulateAction : FileAction() {
    override fun run(project: Project, file: Path) {
        val here = ProblemFolder.find(file)
        val design = here?.design ?: file
        val tb = here?.testbench?.takeIf { Files.exists(it) } ?: ProblemFolder.testbenchNextTo(file)
            ?: return tell(project, "No testbench next to this file (tb.v, *_tb.v or tb_*.v).", NotificationType.WARNING)
        background(project, "Simulating on BitFlow") {
            val r = BitflowSettings.client().simulate(read(design), read(tb))
            onUi {
                output(project).showLog("Simulation: ${if (r.success) "finished" else r.status}", r.log, design.parent)
                if (r.vcd != null) output(project).showWave(r.vcd)
            }
        }
    }
}

class SubmitAction : FileAction() {
    override fun update(e: AnActionEvent) {
        super.update(e)
        val file = e.getData(CommonDataKeys.VIRTUAL_FILE)?.local()
        if (e.presentation.isEnabled) e.presentation.isEnabled = file != null && ProblemFolder.find(file) != null
    }
    override fun run(project: Project, file: Path) {
        val here = ProblemFolder.find(file) ?: return tell(project, "Submit from a problem's folder (Open a Problem).", NotificationType.WARNING)
        background(project, "Grading on BitFlow's hidden tests") {
            // Testbench and formal problems grade the tb.v or harness.v you wrote; design problems only the design.
            val tb = if (here.type == "design") null else read(here.testbench)
            val s = BitflowSettings.client().submit(here.slug, read(here.design), tb)
            val log = s.verdicts.joinToString("\n") { "${if (it.passed) "pass" else "FAIL"}  ${it.description}${it.error?.let { e -> "\n      $e" } ?: ""}" } +
                (s.errorMessage?.let { "\n$it" } ?: "")
            onUi { output(project).showLog(if (s.accepted) "Accepted (${s.passed}/${s.total})" else "Not accepted yet: ${s.passed}/${s.total} passed", log, here.dir) }
            if (s.accepted) tell(project, "Accepted: ${s.passed}/${s.total}${if (s.xpEarned > 0) ", +${s.xpEarned} XP" else ""}.", NotificationType.INFORMATION,
                "Open on BitFlow" to "/problems/${here.slug}")
        }
    }
}

class FormalAction : FileAction() {
    override fun run(project: Project, file: Path) {
        val here = ProblemFolder.find(file)
        val design = if (here?.type == "formal") here.design else file
        val harness = here?.takeIf { it.type == "formal" }?.testbench?.takeIf { Files.exists(it) }
        onUi {
            JBPopupFactory.getInstance().createPopupChooserBuilder(listOf("bmc", "prove", "cover")).setTitle("Formal Check")
                .setItemChosenCallback { mode ->
                    background(project, "Formal $mode on BitFlow") {
                        val r = BitflowSettings.client().formal(read(design), harness?.let(::read), mode)
                        val where = r.failedLine?.let { " at line $it${r.failedStep?.let { s -> ", step $s" } ?: ""}" } ?: ""
                        onUi {
                            output(project).showLog("Formal $mode: ${r.status}$where", r.error ?: "", design.parent)
                            if (r.vcd != null) output(project).showWave(r.vcd)
                        }
                    }
                }.createPopup().showCenteredInCurrentWindow(project)
        }
    }
}

class TodayAction : BitflowAction() {
    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        background(project, "Reading today on BitFlow") {
            val t = BitflowSettings.client().today()
            val lines = listOfNotNull(
                "Streak: ${t.streak} day${if (t.streak == 1) "" else "s"}",
                t.dailyTitle?.let { "Daily: $it${if (t.claimedToday) " (done)" else " (+${t.bonusXp} XP)"}" },
                t.dueCards?.let { "Flashcards due: $it" },
                t.league?.let { "${it.tierName} league: #${it.rank} of ${it.of}" })
            tell(project, lines.joinToString("<br>"), NotificationType.INFORMATION,
                *listOfNotNull(t.dailySlug?.let { "Daily challenge" to "/problems/$it" }, "Flashcards" to "/review", "League" to "/leagues").toTypedArray())
        }
    }
}
