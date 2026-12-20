#!/bin/sh
# Mette insieme le due lingue, le immagini e le due librerie, così come npm le ha scaricate.
set -e
cd "$(dirname "$0")"
rm -rf dist/*
mkdir -p dist
cp -r index.html style.css page.js roboto-flex.woff2 images/* dist/
cp node_modules/gsap/dist/gsap.min.js node_modules/gsap/dist/ScrollTrigger.min.js node_modules/lenis/dist/lenis.min.js dist/
node translate.mjs
