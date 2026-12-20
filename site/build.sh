#!/bin/sh
# Mette insieme la pagina, le immagini e le due librerie, così come npm le ha scaricate.
set -e
cd "$(dirname "$0")"
rm -rf dist
mkdir dist
cp index.html style.css page.js roboto-flex.woff2 images/*.webp dist/
cp node_modules/gsap/dist/gsap.min.js node_modules/gsap/dist/ScrollTrigger.min.js node_modules/lenis/dist/lenis.min.js dist/
