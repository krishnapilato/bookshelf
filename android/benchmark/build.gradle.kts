// Measures the app from outside, as a person uses it, on a real build (R8, not debuggable) with fake books.
// Run with scripts/benchmark.sh; results end up in docs/prestazioni.md.
plugins {
    alias(libs.plugins.android.test)
}

android {
    namespace = "it.biblioteca.bookshelf.benchmark"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        minSdk = 31
        targetSdk = 37
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    targetProjectPath = ":app"
    experimentalProperties["android.experimental.self-instrumenting"] = true

    flavorDimensions += "backend"
    productFlavors {
        create("mock") {
            dimension = "backend"
        }
    }

    buildTypes {
        // The build being measured.
        create("preview") {
            signingConfig = signingConfigs.getByName("debug")
        }
        // The same without R8, to record the Baseline Profile with the original names.
        create("profile") {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

kotlin {
    compilerOptions {
        allWarningsAsErrors = true
    }
}

dependencies {
    implementation(libs.androidx.benchmark.macro)
    implementation(libs.androidx.test.ext.junit)
    implementation(libs.androidx.test.uiautomator)
    implementation(libs.junit)
}
