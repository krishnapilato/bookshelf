import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.dependency.analysis)
    alias(libs.plugins.roborazzi)
    alias(libs.plugins.aboutlibraries)
}

// The upload key of the Play Store: its path and passwords stay on this computer, in a file Git ignores.
val uploadKey: Properties? = rootProject.file("keystore.properties").takeIf { it.exists() }?.let { file ->
    Properties().apply { file.inputStream().use(::load) }
}

// A bundle for the store holds every processor and Google splits it: it must not be split here too.
val bundling = gradle.startParameter.taskNames.any { it.contains("bundle", ignoreCase = true) }

android {
    namespace = "it.biblioteca.bookshelf"
    // 37.2: Compose 1.13 needs at least Android 37.1 APIs to compile against.
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        applicationId = "it.biblioteca.bookshelf"
        // Android 12 and later; built and tested for Android 17.
        minSdk = 31
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    // "mock": fake catalog and fake proxy, already paired with a test phone. "live": Supabase and the Go proxy.
    // Screens only see the interfaces in it.biblioteca.bookshelf.data, so the two never touch UI code.
    flavorDimensions += "backend"
    productFlavors {
        create("mock") {
            dimension = "backend"
            applicationIdSuffix = ".mock"
            versionNameSuffix = "-mock"
        }
        // The real library: Supabase and the Go proxy, paired with the back office through a QR.
        create("live") {
            dimension = "backend"
        }
    }

    // One APK per CPU architecture for direct installs (the ML Kit models are native and large).
    splits {
        abi {
            isEnable = !bundling
            reset()
            include("arm64-v8a", "x86_64")
            isUniversalApk = false
        }
    }

    signingConfigs {
        uploadKey?.let { key ->
            create("upload") {
                storeFile = file(key.getProperty("storeFile"))
                storePassword = key.getProperty("storePassword")
                keyAlias = key.getProperty("keyAlias")
                keyPassword = key.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Without the key the build still works, only unsigned.
            signingConfig = signingConfigs.findByName("upload")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        // Optimized like a release (R8, not debuggable) but signed with the local debug key: to try the mock
        // build on a real phone at real speed. Debug builds of Compose are several times slower.
        create("preview") {
            initWith(getByName("release"))
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
            versionNameSuffix = "-preview"
        }
        // Like preview but without R8, only to record the Baseline Profile with the original names.
        create("profile") {
            initWith(getByName("preview"))
            isMinifyEnabled = false
            isShrinkResources = false
            matchingFallbacks += "release"
            versionNameSuffix = "-profile"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    // Italian and English only (the two in res/xml/locales_config.xml): no other languages from libraries end up
    // in the APK.
    androidResources {
        localeFilters += listOf("it", "en")
    }

    buildFeatures {
        compose = true
    }

    // Interface and screenshot tests run on the computer, on Robolectric with the real Android graphics code.
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            isReturnDefaultValues = true
            // Pictures come from the same renderer as a phone; the default one at times returns an empty window.
            all { it.systemProperty("robolectric.pixelCopyRenderMode", "hardware") }
        }
    }

    lint {
        abortOnError = true
        warningsAsErrors = true
        checkAllWarnings = true
        checkDependencies = true
        checkReleaseBuilds = true
        // Version-update nags are handled by hand (see gradle/libs.versions.toml), not by the build.
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion")
    }
}

// The reference pictures are part of the code: a visual change shows up in the diff.
roborazzi {
    outputDir = file("src/testMock/screenshots")
}

// Mock data must never be shippable: the mock flavor has no release variant at all.
androidComponents {
    beforeVariants(selector().withFlavor("backend" to "mock").withBuildType("release")) { variant ->
        variant.enable = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_21
        allWarningsAsErrors = true
    }
}

// Declared here because Android only creates it later: the interface tests exist for this variant alone.
val testMockDebugImplementation: Configuration = configurations.create("testMockDebugImplementation")

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.animation)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.runtime)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.paging.common)
    implementation(libs.androidx.paging.compose)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.serialization.core)
    implementation(libs.androidx.core)
    // Only the list of the open source libraries (generated at build time), shown with the app's own look.
    implementation(libs.aboutlibraries.core)
    // Links open in a Chrome tab inside the app, so whoever taps one stays in Bookshelf.
    implementation(libs.androidx.browser)
    // Installs the Baseline Profile also when the APK is installed by hand, without the Play Store.
    runtimeOnly(libs.androidx.profileinstaller)
    "liveImplementation"(libs.kotlinx.serialization.json)
    // Private people sign in with a passkey; up to Android 13 Google Play services is what keeps it.
    "liveImplementation"(libs.androidx.credentials)
    "liveImplementation"(libs.androidx.credentials.play.services.auth)

    implementation(libs.androidx.annotation.experimental)
    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)
    runtimeOnly(libs.androidx.camera.camera2)
    implementation(libs.mlkit.barcode.scanning.api)
    implementation(libs.mlkit.barcode.scanning.common)
    implementation(libs.mlkit.text.recognition.api)
    implementation(libs.mlkit.vision.common)
    // Barcode and Latin text models come from Google Play services, not inside the APK: about 18 MB less.
    // Reading still happens fully on the phone; ScanModels makes sure the models are there before scanning.
    implementation(libs.play.services.base)
    implementation(libs.play.services.tasks)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)

    debugRuntimeOnly(libs.androidx.compose.ui.test.manifest)
    "testMockImplementation"(platform(libs.androidx.compose.bom))
    "testMockImplementation"(libs.androidx.compose.ui.test.junit4)
    testMockDebugImplementation(libs.androidx.test.ext.junit)
    testMockDebugImplementation(libs.robolectric)
    testMockDebugImplementation(libs.roborazzi)
}
