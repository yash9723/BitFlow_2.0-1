package com.bitflowvlsi.jetbrains

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/** Inside a headless IDE: the plugin loads, its actions are registered, and the waveform page can't be broken by a VCD. */
class PluginTest : BasePlatformTestCase() {
    fun testActionsAreRegistered() {
        for (id in listOf("BitFlow.OpenProblem", "BitFlow.Simulate", "BitFlow.Submit", "BitFlow.Formal", "BitFlow.Today", "BitFlow.SignIn", "BitFlow.SignOut")) {
            assertNotNull(id, ActionManager.getInstance().getAction(id))
        }
    }

    fun testWaveformPageCarriesTheVcdAsBase64() {
        val html = BitflowOutput.waveHtml("\$var reg 1 ! </script><img src=x onerror=alert(1)> \$end\n", light = false)
        assertTrue(html.contains("bitflowWave(\""))
        assertFalse(html.contains("<img"))
    }
}
