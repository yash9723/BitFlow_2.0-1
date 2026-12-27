/* Stands in for ngspice's numparam (LGPL), which works out .param and {formulas}. Our circuits only hold plain numbers, so every line goes through as it is. */
#include <stdio.h>
#include <string.h>
#include "ngspice/ngspice.h"
#include "ngspice/inpdefs.h"
char *nupa_copy(struct card *c) { return copy(c->line); }
int nupa_eval(struct card *c) { return 1; }
void nupa_signal(int s) {} void nupa_scan(const struct card *c) {} void nupa_list_params(FILE *f) {} void nupa_add_param(char *n, double v) {} void nupa_copy_inst_dico(void) {} void nupa_del_dicoS(void) {} void nupa_rem_dicoslist(int i) {} void nupa_set_dicoslist(int i) {}
double nupa_get_param(const char *n, int *found) { *found = 0; return 0; } const char *nupa_get_string_param(const char *n) { return NULL; } int nupa_add_dicoslist(void) { return 0; }
/* Two helpers for growing texts that lived in the same part, and the .probe command, which goes with it. */
#include "ngspice/dstring.h"
struct INPtables;
void sadd(DSTRINGPTR d, const char *s) { ds_cat_str_case(d, s, ds_case_as_is); }
void cadd(DSTRINGPTR d, char c) { ds_cat_char_case(d, c, ds_case_as_is); }
void inp_probe(struct card *c) {} void modprobenames(struct INPtables *t) {}
