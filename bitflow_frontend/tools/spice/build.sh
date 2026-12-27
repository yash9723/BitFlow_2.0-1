#!/bin/bash
# ngspice for /analog, for browsers and for our server: public/analog/spice.bin (the program, gzipped) and lib/analog/spice.mjs (the way in). Run it in a Debian trixie container:
#   apt-get install -y ngspice emscripten autoconf automake libtool bison flex make gcc dpkg-dev && apt-get source ngspice      (with deb-src in the sources)
#   tools/spice/build.sh <the ngspice source> <the repository's bitflow_frontend>
# Left out: XSPICE and the table models (GPL), KLU and OSDI, CIDER, and numparam (LGPL), which plain.c stands in for. So netlists hold plain numbers only.
set -e; SRC=$1; OUT=$2; WORK=${WORK:-/tmp/ng}
if [ ! -f "$WORK/web/src/.libs/libngspice.a" ]; then
  cp -r "$SRC" "$WORK"; cd "$WORK"; find . -name Makefile.am | xargs sed -i -E "s/(^|[ \t])-shared($|[ \t])/\1\2/g"; ./autogen.sh > /tmp/autogen.log 2>&1; mkdir web; cd web
  emconfigure ../configure --host=wasm32-unknown-emscripten --with-ngshared --disable-xspice --disable-cider --disable-openmp --disable-klu --disable-osdi --disable-debug --without-x --with-readline=no --disable-shared --enable-static CFLAGS="-O3 -Wno-everything" > /tmp/configure.log 2>&1
  find . -name Makefile | xargs sed -i "s/^STATIC = -shared/STATIC = -static/"; emmake make -j6 > /tmp/make.log 2>&1
fi
cd "$WORK/web"; cp src/.libs/libngspice.a /tmp/plain.a; emar d /tmp/plain.a mystring.o spicenum.o xpressn.o inpc_probe.o; emranlib /tmp/plain.a
emcc -O3 -Wno-everything -I ../src/include -I src/include "$OUT/tools/spice/spice.c" "$OUT/tools/spice/plain.c" /tmp/plain.a -o /tmp/spice.mjs -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,worker -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432 -s STACK_SIZE=2097152 -s EXPORTED_FUNCTIONS=_malloc,_free -s EXPORTED_RUNTIME_METHODS=ccall,HEAPF64 -s FILESYSTEM=1
# the page hands the program over itself, so nothing should look for a file
sed -E 's/new URL\("spice\.wasm", ?import\.meta\.url\)\.href/"spice.wasm"/' /tmp/spice.mjs > "$OUT/lib/analog/spice.mjs"; gzip -9 -n -c /tmp/spice.wasm > "$OUT/public/analog/spice.bin"; ls -la "$OUT/lib/analog/spice.mjs" "$OUT/public/analog/spice.bin"
