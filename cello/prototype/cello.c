/* Bowed cello prototype: physical model + performer layer, no samples.
 *
 *   events (stdin) -> performer (note logic, bow gestures, vibrato)
 *                  -> 4 coupled strings (bow friction, transverse + torsional waves), 2x oversampled
 *                  -> body (modal bank) -> stereo float32 (stdout)
 *
 * Only features that exist in a gen~ codebox are used (delays, one-poles, loops over small
 * tables), so the per-sample code can be ported line by line.
 *
 * Event lines, sorted by time:   <sec> on <midi> <vel 1-127> [string 0-3, -1 = auto]
 *                                <sec> off <midi>
 *                                <sec> cc <name> <0..1>     see cc_names
 *                                <sec> mode <0 arco | 1 spiccato | 2 pizz | 3 tremolo>
 *                                <sec> end
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "body.h" /* BODY_N, body_f, body_q, body_l, body_r: made by body.py */

#define SR 48000.0
#define OS 2
#define FS (SR * OS)
#define NS 4
#define DL 4096
#define TAU 6.283185307179586

static double clampd(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
static unsigned rs = 12345;
static double rnd(void) { rs = rs * 1664525u + 1013904223u; return (int)rs / 2147483648.0; } /* -1..1 */
static double mtof(double m) { return 440.0 * pow(2, (m - 69) / 12); }

/* ---------------------------------------------------------------- strings */
typedef struct {
  double nut[DL], bri[DL], tnut[DL], tbri[DL];
  double Z, Zt, lp, tlp1, tlp2;
  double a, g, ga; /* loss filter and gain */
  int slip;
} Str;
static Str S[NS];
static int wp;
static const double OPEN[NS] = {36, 43, 50, 57};
static const double ZT[NS] = {1.35, 0.95, 0.70, 0.55}; /* transverse impedance, kg/s */
static const double MU_S = 1.0, MU_D = 0.3, V0 = 0.055;
static const double Z_BODY = 260; /* resistive bridge: couples the strings together */

/* cubic Lagrange read, d >= 1 samples ago */
static double rd(const double *b, double d) {
  int i = (int)d; double f = d - i;
  if (i < 2) return b[(wp - i) & (DL - 1)] * (1 - f) + b[(wp - i - 1) & (DL - 1)] * f;
  double xm = b[(wp - i + 1) & (DL - 1)], x0 = b[(wp - i) & (DL - 1)];
  double x1 = b[(wp - i - 1) & (DL - 1)], x2 = b[(wp - i - 2) & (DL - 1)];
  return -f * (f - 1) * (f - 2) / 6 * xm + (f + 1) * (f - 1) * (f - 2) / 2 * x0
         - (f + 1) * f * (f - 2) / 2 * x1 + (f + 1) * f * (f - 1) / 6 * x2;
}

/* one-pole a such that |H(fh)| = G */
static double pole_for(double G, double fh) {
  double c = cos(TAU * fh / FS), q = G * G;
  double B = (1 - q * c) / (1 - q);
  return B - sqrt(B * B - 1);
}

/* f0, decay time, decay time at 3 kHz */
static void set_loss(Str *s, double f, double t60, double t60h) {
  s->g = pow(10, -3 / (f * t60));
  double G = clampd(pow(10, -3 / (f * t60h)) / s->g, 0.02, 0.9995);
  s->a = pole_for(G, 3000);
}

/* one oversampled step of the four strings; returns the force on the bridge */
static double strings(const double *f0, const double *vb, const double *N, const double *beta,
                      const double *fext, double noise) {
  double a[NS], b[NS], ta[NS], tb[NS], sum = 0, sz = Z_BODY, F = 0;
  for (int i = 0; i < NS; i++) {
    Str *s = &S[i];
    double P = FS / f0[i] - s->a / (1 - s->a), be = beta[i];
    a[i] = -rd(s->nut, (1 - be) * P);
    double x = rd(s->bri, be * P);
    s->lp += (1 - s->a) * (x - s->lp);
    b[i] = -s->g * s->lp;
    sum += 2 * s->Z * x; sz += s->Z;
    F += 2 * s->Z * x;
    double Pt = FS / (f0[i] * 5.2) ; /* torsional waves: faster, heavily damped */
    s->tlp1 += 0.6 * (rd(s->tnut, clampd((1 - be) * Pt - 0.67, 1, DL - 4)) - s->tlp1);
    s->tlp2 += 0.6 * (rd(s->tbri, clampd(be * Pt - 0.67, 1, DL - 4)) - s->tlp2);
    ta[i] = -0.6 * s->tlp1; tb[i] = -0.6 * s->tlp2;
  }
  double vbr = sum / sz;
  for (int i = 0; i < NS; i++) {
    Str *s = &S[i];
    b[i] += vbr;
    double vh = a[i] + b[i], th = ta[i] + tb[i], f = 0;
    if (N[i] > 1e-6) { /* bow friction, solved exactly (Friedlander, with hysteresis) */
      double Y = 0.5 / s->Z + 0.5 / s->Zt;
      double D = vb[i] - vh - th, sg = D < 0 ? -1 : 1; D = fabs(D);
      double k = 1 + noise * (s->slip ? 1 : 0.25);
      double A = Y * N[i] * MU_D * k, B = Y * N[i] * (MU_S - MU_D) * k;
      double p = V0 - D + A, q = V0 * (A + B - D), disc = p * p - 4 * q, d = -1;
      if (D > A + B || s->slip) if (disc >= 0) d = 0.5 * (-p + sqrt(disc));
      if (d > 0) { f = sg * (D - d) / Y; s->slip = 1; }
      else { f = sg * D / Y; s->slip = 0; }
    } else s->slip = 0;
    double ft = f; f += fext[i];
    double o = f * 0.5 / s->Z, ot = ft * 0.5 / s->Zt;
    s->nut[wp] = b[i] + o; s->bri[wp] = a[i] + o;
    s->tnut[wp] = tb[i] + ot; s->tbri[wp] = ta[i] + ot;
  }
  wp = (wp + 1) & (DL - 1);
  return F;
}

/* ------------------------------------------------------------------- body */
static double bz1[BODY_N], bz2[BODY_N], bb0[BODY_N], ba1[BODY_N], ba2[BODY_N];
static void body_init(void) {
  for (int i = 0; i < BODY_N; i++) {
    double w = TAU * body_f[i] / SR, al = sin(w) / (2 * body_q[i]);
    bb0[i] = al / (1 + al); ba1[i] = -2 * cos(w) / (1 + al); ba2[i] = (1 - al) / (1 + al);
  }
}
static void body(double x, double *l, double *r) {
  double L = 0, R = 0;
  for (int i = 0; i < BODY_N; i++) {
    double y = bb0[i] * x + bz1[i];
    bz1[i] = bz2[i] - ba1[i] * y; bz2[i] = -bb0[i] * x - ba2[i] * y;
    L += body_l[i] * y; R += body_r[i] * y;
  }
  *l = L; *r = R;
}

/* -------------------------------------------------------------- performer */
enum { C_EXPR, C_PRESS, C_POS, C_VIB, C_RATE, C_NOISE, C_HUMAN, NCC };
static const char *cc_names[NCC] = {"expr", "press", "pos", "vib", "rate", "noise", "human"};
static double cc_t[NCC] = {.5, .5, .5, .5, .5, .5, .5}, cc[NCC];
enum { ARCO, SPICC, PIZZ, TREM };
static int mode = ARCO;
static int held[16], heldv[16], nheld;
static int cur = -1, cs = 3, dir = -1, bowing;
static double pit[NS], pit0[NS], pit1[NS], gt[NS], gd[NS]; /* per string glide, in semitones */
static int fing[NS]; static double lift[NS];                /* finger down, time since release */
static double con[NS], con_t[NS], con_r[NS];               /* bow contact per string */
static double v1, v2, tau_v = .02, tnote = 9, nvel = .6, acc, trem_t, sp_len;
static double pz_t = 9, pz_a; static int pz_s;
static double sw_a, sw_t = .05, idle = 9, vph, vibenv, dr_p, dr_v, dr_f, dr_r, vr;

static int pick_string(int note, int legato) {
  int hi = 0;
  for (int i = 0; i < NS; i++) if (note >= OPEN[i]) hi = i;
  /* stay on the string for small steps, as a player does in a melodic line */
  if (legato && note > OPEN[cs] && note - OPEN[cs] <= 9 && abs(note - cur) <= 4) return cs;
  return hi;
}

static void note_on(int note, int vel, int str, int isreturn) {
  int legato = cur >= 0 && mode != PIZZ && mode != SPICC;
  int s = str >= 0 ? str : pick_string(note, legato);
  double v = vel / 127.0, T;
  if (note < OPEN[s]) return;
  T = legato && s == cs ? 0.012 * pow(18, pow(1 - v, 1.5)) : 0; /* soft key = slow slide */
  pit0[s] = pit[s]; pit1[s] = note; gt[s] = 0; gd[s] = T;
  if (!(legato && s == cs)) pit[s] = pit0[s] = note;
  fing[s] = 1; lift[s] = 0;
  if (s != cs) { fing[cs] = 0; lift[cs] = 0; }
  if (mode == PIZZ) {
    pz_t = 0; pz_a = 0.6 + 5 * v * v; pz_s = s;
    for (int i = 0; i < NS; i++) con_t[i] = 0;
  } else {
    for (int i = 0; i < NS; i++) { con_t[i] = i == s; con_r[i] = legato ? 1 / .035 : 1 / .012; }
    if (!legato) { /* new bow stroke */
      dir = -dir; tnote = 0; acc = v;
      /* the arm builds up its speed: slowly from silence with a soft key, briefly at a bow change */
      if (idle > .06) { sw_a = .85 * (1 - v); sw_t = .02 + .13 * (1 - v); } else { sw_a = .75 - .35 * v; sw_t = .03; }
      if (idle > .06) vibenv = 0; else vibenv *= .5; /* bow change inside a phrase */
      tau_v = 0.020 * pow(0.11, v); nvel = v; sp_len = 0.052 + 0.035 * (1 - v);
    }
  }
  if (legato && !isreturn) vibenv *= 0.45;
  cs = s; cur = note; bowing = mode != PIZZ;
}

static void note_off(int note) {
  int k = -1;
  for (int i = 0; i < nheld; i++) if (held[i] == note) k = i;
  if (k >= 0) { for (int i = k; i < nheld - 1; i++) { held[i] = held[i + 1]; heldv[i] = heldv[i + 1]; } nheld--; }
  if (note != cur) return;
  if (nheld) { note_on(held[nheld - 1], heldv[nheld - 1], -1, 1); return; }
  cur = -1; bowing = 0; tau_v = .035;
  for (int i = 0; i < NS; i++) { con_t[i] = 0; con_r[i] = 1 / .09; }
  fing[cs] = 0; lift[cs] = 0;
}

static double slow(double *s, double rate) { /* smooth random walk, about -1..1 */
  double k = TAU * rate / SR;
  *s += k * (rnd() * sqrt(1.5 / k) - *s); return *s;
}

int main(int argc, char **argv) {
  FILE *dbg = argc > 1 ? fopen(argv[1], "wb") : 0;
  static char line[256]; int more = 1; double et = -1; char ev[32], a1[32]; double x1, x2; int nf = 0;
  double f0[NS], vb[NS], N[NS], beta[NS], fext[NS], dc = 0, betas = .1;
  body_init();
  memcpy(cc, cc_t, sizeof cc);
  for (int i = 0; i < NS; i++) { S[i].Z = ZT[i]; S[i].Zt = ZT[i] * 2.5; pit[i] = pit1[i] = OPEN[i]; lift[i] = 9; }
  for (long n = 0;; n++) {
    double t = n / SR, dt = 1 / SR;
    while (more) {
      if (et < 0) {
        if (!fgets(line, sizeof line, stdin)) { more = 0; break; }
        x1 = 0; x2 = -1; a1[0] = 0;
        if ((nf = sscanf(line, "%lf %31s %31s %lf %lf", &et, ev, a1, &x1, &x2)) < 2) { et = -1; continue; }
      }
      if (et > t) break;
      et = -1;
      if (!strcmp(ev, "end")) { if (dbg) fclose(dbg); return 0; }
      else if (!strcmp(ev, "mode")) mode = atoi(a1);
      else if (!strcmp(ev, "cc")) { for (int i = 0; i < NCC; i++) if (!strcmp(a1, cc_names[i])) cc_t[i] = x1; }
      else if (!strcmp(ev, "off")) note_off(atoi(a1));
      else if (!strcmp(ev, "on")) {
        int m = atoi(a1);
        if (nheld < 16) { held[nheld] = m; heldv[nheld++] = (int)x1; }
        note_on(m, (int)x1, nf > 4 ? (int)x2 : -1, 0);
      }
    }
    if (!more && et < 0) break;

    /* --- controls --- */
    for (int i = 0; i < NCC; i++) cc[i] += (cc_t[i] - cc[i]) * dt / .02;
    double h = 2 * cc[C_HUMAN];
    double np = slow(&dr_p, 1.5), nv = slow(&dr_v, 4), nfm = slow(&dr_f, 3), nr = slow(&dr_r, 1);
    tnote += dt; idle = cur < 0 ? idle + dt : 0;

    /* bow speed: expression sets the target, the arm is a two-pole lag */
    double vt = 0.045 * pow(14, cc[C_EXPR]) * (1 + .05 * h * nv);
    double sw = 0;
    if (mode == TREM && bowing) {
      trem_t -= dt;
      if (trem_t < 0) { dir = -dir; trem_t = (1 + .12 * h * rnd()) / 11.5; tau_v = .007; }
    }
    if (mode == SPICC) vt *= 1.0 + .8 * nvel;
    else { vt *= 1 + .35 * acc * exp(-tnote / .07); sw = sw_a * exp(-tnote / sw_t); }
    double goal = bowing ? dir * vt * (1 - sw) : 0;
    v1 += (goal - v1) * dt / tau_v; v2 += (v1 - v2) * dt / tau_v;

    /* contact point moves to the bridge when playing louder */
    double be = 0.145 - 0.05 * cc[C_EXPR] + 0.10 * (0.5 - cc[C_POS]);
    betas = clampd(be * (1 + .02 * h * nfm), .05, .25);

    /* vibrato grows after the note starts; the finger rolls mostly below the note */
    vibenv += ((tnote > .12 || cur < 0 ? 1 : 0) - vibenv) * dt / .22;
    vr = (4.4 + 2.2 * cc[C_RATE]) * (1 + .06 * h * nr);
    vph += vr * dt; if (vph > 1) vph -= 1;
    double vd = 2 * cc[C_VIB] * vibenv * (1 + .15 * h * nv);
    double vib = 0.17 * vd * (sin(TAU * vph) + .12 * sin(2 * TAU * vph) - .25);

    /* Force relative to the largest one that keeps Helmholtz motion (Schelleng), so the string
       speaks at every dynamic; "press" goes from light and airy to hard-pressed. */
    double pr = 0.18 * pow(2.78, cc[C_PRESS]) * (1 + .05 * h * nfm);
    if (mode != SPICC) pr *= 1 + .7 * acc * exp(-tnote / .05);
    double vf = fmax(fabs(v2), .77 * vt * (1 - .5 * sw));

    pz_t += dt;
    for (int i = 0; i < NS; i++) {
      if (gd[i] > 0) {
        gt[i] += dt; double u = clampd(gt[i] / gd[i], 0, 1);
        pit[i] = pit0[i] + (pit1[i] - pit0[i]) * (.5 - .5 * cos(TAU / 2 * u));
        if (u >= 1) gd[i] = 0;
      }
      lift[i] += dt;
      if (!fing[i] && lift[i] > .35) pit[i] = OPEN[i];
      int stopped = pit[i] > OPEN[i] + .01;
      double p = pit[i];
      if (stopped && i == cs) p += vib + .035 * h * np;
      f0[i] = mtof(p);
      if ((n & 31) == 0) {
        double T = stopped ? 1.2 : 3.0, Th = stopped ? .049 : .091;
        if (mode == PIZZ && stopped) { T = 1.0; Th = .05; }
        if (stopped && !fing[i]) { T = .45; Th = .05; } /* finger leaving the string */
        set_loss(&S[i], mtof(pit[i]), T * pow(110 / mtof(pit[i]), .4), Th);
      }
      double st = con_r[i] * dt;
      con[i] += clampd(con_t[i] - con[i], -st, st);
      double c = con[i];
      if (mode == SPICC) c = i == cs && tnote < sp_len ? 1.3 * pow(sin(TAU / 2 * tnote / sp_len), 1.2) : 0;
      vb[i] = v2; beta[i] = betas;
      N[i] = c * pr * 2 * S[i].Z * vf / (betas * 0.5);
      fext[i] = 0;
      if (i == pz_s && pz_t < .02) { /* finger pulls the string for 12 ms, then lets go */
        beta[i] = .19;
        fext[i] = pz_a * (pz_t < .012 ? pow(sin(TAU / 4 * pz_t / .012), 2)
                        : pz_t < .0125 ? .5 + .5 * cos(TAU / 2 * (pz_t - .012) / .0005) : 0);
      } else if (i == pz_s && pz_t < 9 && mode == PIZZ) beta[i] = .19;
    }

    /* --- sound --- */
    double F = 0;
    for (int k = 0; k < OS; k++)
      F += strings(f0, vb, N, beta, fext, rnd() * .5 * cc[C_NOISE]) / OS;
    dc += (F - dc) * TAU * 20 / SR;
    double l, r; body(F - dc, &l, &r);
    float out[2] = {l, r}; fwrite(out, 4, 2, stdout);
    if (dbg) { float d[4] = {F, S[cs].slip, v2, N[cs]}; fwrite(d, 4, 4, dbg); }
  }
  return 0;
}
