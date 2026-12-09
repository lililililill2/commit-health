import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

// Machine-specific values live in the git-ignored local.properties (or -P flags):
//   commitHealth.debugGoogleWebClientId=<web OAuth client ID used by the local server>
//   commitHealth.releaseGoogleWebClientId=<web OAuth client ID used by the production server>
//   commitHealth.debugApiBaseUrl=http://localhost:8080/api   (default; use with adb reverse)
//   commitHealth.releaseApiBaseUrl=https://<production API host>/api
//   commitHealth.debugWebUrl / commitHealth.releaseWebUrl=<website opened from settings; optional>
// Release signing (keep the keystore outside the repo and never commit these values):
//   commitHealth.releaseStoreFile=<absolute path to the .jks keystore>
//   commitHealth.releaseStorePassword / commitHealth.releaseKeyAlias / commitHealth.releaseKeyPassword
val localProperties = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use(::load)
}

/** Raw value for signing settings, which are not compiled into the app. */
fun secretSetting(name: String): String? =
    localProperties.getProperty(name) ?: providers.gradleProperty(name).orNull

fun buildSetting(name: String, default: String = ""): String {
    val value = localProperties.getProperty(name) ?: providers.gradleProperty(name).orNull ?: default
    require(!value.contains('"') && !value.contains('\\')) { "$name has invalid characters" }
    return "\"$value\""
}

android {
    namespace = "com.commithealth.mobile"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.commithealth.mobile"
        minSdk = 34
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    // Without a keystore the release build stays unsigned, as before; it cannot be installed.
    val releaseStore = secretSetting("commitHealth.releaseStoreFile")?.takeIf { it.isNotBlank() }
    signingConfigs {
        if (releaseStore != null) {
            create("release") {
                storeFile = file(releaseStore)
                storePassword = secretSetting("commitHealth.releaseStorePassword")
                keyAlias = secretSetting("commitHealth.releaseKeyAlias")
                keyPassword = secretSetting("commitHealth.releaseKeyPassword")
            }
        }
    }

    buildTypes {
        debug {
            buildConfigField(
                "String",
                "API_BASE_URL",
                buildSetting("commitHealth.debugApiBaseUrl", "http://localhost:8080/api")
            )
            buildConfigField(
                "String",
                "GOOGLE_WEB_CLIENT_ID",
                buildSetting("commitHealth.debugGoogleWebClientId")
            )
            buildConfigField("String", "WEB_URL", buildSetting("commitHealth.debugWebUrl"))
        }
        release {
            if (releaseStore != null) signingConfig = signingConfigs.getByName("release")
            buildConfigField("String", "API_BASE_URL", buildSetting("commitHealth.releaseApiBaseUrl"))
            buildConfigField(
                "String",
                "GOOGLE_WEB_CLIENT_ID",
                buildSetting("commitHealth.releaseGoogleWebClientId")
            )
            buildConfigField("String", "WEB_URL", buildSetting("commitHealth.releaseWebUrl"))
            // Shrinking stays off: R8 stripped classes that WorkManager and lifecycle load by
            // reflection, and the release app crashed on start. Size matters less than a safe demo.
            optimization {
                enable = false
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        buildConfig = true
        compose = true
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.credentials)
    // Play services auth pulls an old Fragment; Activity Result APIs need 1.3+.
    implementation(libs.androidx.fragment.ktx)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.credentials.play.services.auth)
    implementation(libs.googleid)
    implementation(libs.androidx.health.connect.client)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    testImplementation(libs.junit)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
}