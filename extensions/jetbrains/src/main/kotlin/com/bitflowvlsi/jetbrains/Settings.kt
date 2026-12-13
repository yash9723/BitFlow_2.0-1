package com.bitflowvlsi.jetbrains

import com.intellij.credentialStore.CredentialAttributes
import com.intellij.credentialStore.generateServiceName
import com.intellij.ide.passwordSafe.PasswordSafe
import com.intellij.ide.util.PropertiesComponent

/** The site and the token. The token lives in the IDE's password safe; BITFLOW_TOKEN and BITFLOW_URL override for tests and CI. */
object BitflowSettings {
    const val DEFAULT_URL = "https://bitflowvlsi.com"
    val TOKEN = Regex("^bf_[A-Za-z0-9_-]{43}$")
    private val attributes = CredentialAttributes(generateServiceName("BitFlow", "token"))

    /** Reads the password safe, which can be slow: call it off the UI thread. */
    var token: String?
        get() = PasswordSafe.instance.getPassword(attributes) ?: System.getenv("BITFLOW_TOKEN")?.trim()?.ifEmpty { null }
        set(value) = PasswordSafe.instance.setPassword(attributes, value)

    var url: String
        get() = System.getenv("BITFLOW_URL")?.trim()?.ifEmpty { null } ?: PropertiesComponent.getInstance().getValue("bitflow.url", DEFAULT_URL)
        set(value) = PropertiesComponent.getInstance().setValue("bitflow.url", value.trim().trimEnd('/'), DEFAULT_URL)

    fun client() = BitflowClient(url, token)
}
