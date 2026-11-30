# ML Kit finds its components by reflection (no-argument constructors): without these rules R8 removes them and
# barcode and text reading fail at runtime in optimized builds.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.mlkit.**.*ComponentRegistrar { <init>(); }
