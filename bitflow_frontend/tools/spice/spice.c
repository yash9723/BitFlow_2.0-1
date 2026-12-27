/* ngspice as a library for a web page: load a circuit, give it commands, read its curves. Everything it prints goes to one text that the page can show. */
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <emscripten.h>
#include "ngspice/sharedspice.h"
static char said[1 << 16]; static int at, dead;
static int put(char *s, int id, void *u) { int n = strlen(s); if (at + n + 2 < (int)sizeof said) { memcpy(said + at, s, n); at += n; said[at++] = '\n'; said[at] = 0; } return 0; }
static int status(char *s, int id, void *u) { return 0; }
static int gone(int code, NG_BOOL now, NG_BOOL quit, int id, void *u) { dead = 1; return 0; }
EMSCRIPTEN_KEEPALIVE int spice_start(void) { return ngSpice_Init(put, status, gone, NULL, NULL, NULL, NULL); }
/* The text is changed: its line ends become ends of strings. */
EMSCRIPTEN_KEEPALIVE int spice_load(char *text) {
  int n = 1, i = 0; for (char *p = text; *p; p++) n += *p == '\n'; char **l = malloc((n + 1) * sizeof *l);
  for (char *p = strtok(text, "\n"); p; p = strtok(NULL, "\n")) l[i++] = p; l[i] = NULL; int r = ngSpice_Circ(l); free(l); return r; }
EMSCRIPTEN_KEEPALIVE int spice_do(char *c) { return ngSpice_Command(c); }
EMSCRIPTEN_KEEPALIVE const char *spice_said(void) { return said; }
EMSCRIPTEN_KEEPALIVE void spice_hush(void) { at = 0; said[0] = 0; }
EMSCRIPTEN_KEEPALIVE int spice_dead(void) { return dead; }
EMSCRIPTEN_KEEPALIVE int spice_length(char *v) { pvector_info i = ngGet_Vec_Info(v); return i ? i->v_length : -1; }
/* Real numbers one after another, or real and imaginary parts in turn. */
EMSCRIPTEN_KEEPALIVE double *spice_real(char *v) { pvector_info i = ngGet_Vec_Info(v); return i ? i->v_realdata : NULL; }
EMSCRIPTEN_KEEPALIVE double *spice_complex(char *v) { pvector_info i = ngGet_Vec_Info(v); return i ? (double *)i->v_compdata : NULL; }
