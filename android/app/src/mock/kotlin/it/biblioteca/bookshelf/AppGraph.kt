package it.biblioteca.bookshelf

import android.content.Context
import android.util.Log
import it.biblioteca.bookshelf.data.Catalog
import it.biblioteca.bookshelf.data.DemoReadings
import it.biblioteca.bookshelf.data.PairResult
import it.biblioteca.bookshelf.data.Pairing
import it.biblioteca.bookshelf.data.Proxy
import it.biblioteca.bookshelf.mock.MockLibrary
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * Mock flavor: everything in memory, and the phone counts as already paired (a fake librarian association,
 * so there is no first-run QR screen). Never part of a release build.
 */
object AppGraph {
    /** 10.000 books, or 100.000 after `adb shell setprop log.tag.Bookshelf100k DEBUG` (the benchmarks do it). */
    private val size = if (Log.isLoggable("Bookshelf100k", Log.DEBUG)) 100_000 else 10_000
    private val library = MockLibrary(CoroutineScope(SupervisorJob() + Dispatchers.Default), size)

    val catalog: Catalog = library
    val proxy: Proxy = library

    /** Fake camera readings for trying the flow without a book or on an emulator. */
    val demo: DemoReadings? = library

    val pairing: Pairing = object : Pairing {
        override val paired: StateFlow<Boolean> = MutableStateFlow(true)

        override suspend fun pair(qr: String) = PairResult.Paired
    }

    /** Nothing to set up: no stored pairing, no network. */
    @Suppress("UNUSED_PARAMETER")
    fun init(context: Context) = Unit
}
