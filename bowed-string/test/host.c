/* Runs the translated codebox: events on stdin, stereo float32 (+ 3 pad meters with -DMETERS) on stdout.
 *   Its first argument: the sample rate; its second: another draw of the noise.
 *   <sec> midi <status> <d1> <d2>     <sec> set <param> <value>     <sec> end
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define pi 3.141592653589793
#define twopi 6.283185307179586
#define halfpi 1.5707963267948966
#define PEEK(d, i) (d[(int)(i)])
#define POKE(d, v, i) (d[(int)(i)] = (v))
static unsigned rs = 12345;
static inline double noise(void) { rs = rs * 1664525u + 1013904223u; return (int)rs / 2147483648.0; }
static inline double clamp(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
#include "codebox.h"
#ifndef VEC
#define VEC 16 /* messages arrive between signal vectors */
#endif
int main(int argc, char **argv) {
  char line[256], ev[32], a[32]; double et = -1, x, y; int more = 1, slot = NRING - 1;
  if (argc > 1) samplerate = atof(argv[1]);
  if (argc > 2) { rs = 7919u * (unsigned)atoi(argv[2]) + 12345u; for (int k = 0; k < 9; k++) noise(); }
  for (long n = 0;; n++) {
    if (n % VEC == 0) while (more) {
      if (et < 0) {
        if (!fgets(line, sizeof line, stdin)) { more = 0; break; }
        x = y = 0; a[0] = 0;
        if (sscanf(line, "%lf %31s %31s %lf %lf", &et, ev, a, &x, &y) < 2) { et = -1; continue; }
      }
      if (et > n / samplerate) break;
      et = -1;
      if (!strcmp(ev, "end")) return 0;
      if (!strcmp(ev, "midi")) { slot = (slot + 1) % NRING; *ring[slot] = atof(a) * 65536 + x * 256 + y; evwrite = slot; }
      else { int k; for (k = 0; k < NPAR && strcmp(PAR[k].n, a); k++); if (k == NPAR) { fprintf(stderr, "no param %s\n", a); return 1; } *PAR[k].v = x; }
    }
    if (!more && et < 0) return 0;
    sample_();
#ifdef METERS
    float o[5] = {out1, out2, out3, out4, out5}; fwrite(o, 4, 5, stdout);
#else
    float o[2] = {out1, out2}; fwrite(o, 4, 2, stdout);
#endif
  }
}
