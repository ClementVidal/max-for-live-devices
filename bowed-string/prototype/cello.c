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
 *                                <sec> mode <0 arco | 1 spiccato | 2 pizz | 3 tremolo | 4 martele>
 *                                <sec> end
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "body.h" /* BODY_N, body_f, body_q, body_l, body_r: made by body.py */

/* Tunable constant. Built with -DTUNE, it can be changed from the environment. */
#ifdef TUNE
static double tune(const char *n, double d) { char *e = getenv(n); return e ? atof(e) : d; }
#define P(n, d) ({ static int _i; static double _v; if (!_i) { _i = 1; _v = tune(n, d); } _v; })
#else
#define P(n, d) (d)
#endif

#define SR 48000.0
#ifndef OS
#define OS 2 /* string oversampling */
#endif
#define CR 16 /* the performer runs once every CR samples, its outputs are ramped */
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
  double a, g;            /* loss filter and gain */
  double c, ad, x[4], y[4]; /* stiffness: all-pass chain and its delay */
  double heat;            /* rosin temperature (scaled) */
  int slip, tact;         /* slipping; steps left before torsion can be skipped */
} Str;
static Str S[NS];
static int wp;
static const double OPEN[NS] = {36, 43, 50, 57};

/* Measured cello strings, C2 G2 D3 A3 (Mansour, Woodhouse and Scavone 2016, part 1, table I):
   impedance, tension, bending stiffness, and the three loss coefficients */
static const double ZT[NS] = {1.46, 1.00, 0.67, 0.56};
static const double TEN[NS] = {131.5, 135.5, 135.9, 171};
static const double EI[NS] = {6.20e-4, 1.88e-4, 2.48e-4, 3.26e-4};
static const double INH[NS] = {97.8e-6, 28.7e-6, 37.9e-6, 39.5e-6};
static const double LF[NS] = {12e-5, 20e-5, 23e-5, 22e-5};
static const double LB[NS] = {4.7e-2, 13e-2, 12.5e-2, 11.4e-2};
static const double LA[NS] = {.07, .04, .11, .12};

/* Bridge: main modes of the measured admittance of a cello (same paper, figure 4a, read off the
   plot): frequency, Q, peak in m/s/N. They load the strings, which gives each note its own
   response and the wolf note near 190 Hz. */
#define NB 16
static const double BF[NB] = {97, 160, 190, 201, 315, 385, 430, 545, 690, 770, 850, 980, 1100, 1750, 2150, 2700};
static const double BQ[NB] = {40, 35, 38, 38, 35, 35, 40, 35, 35, 35, 35, 40, 40, 14, 8, 6};
static const double BY[NB] = {.02, .025, .10, .045, .045, .045, .10, .05, .028, .033, .042, .08, .07, .022, .028, .014};
static double gb0[NB], ga1[NB], ga2[NB], gz1[NB], gz2[NB], gsum;

/* Friction coefficient of rosin against sliding speed, measured (Smith and Woodhouse) */
static double mu(double v) { return .4 * exp(-v / .01) + .45 * exp(-v / .1) + .35; }
static double dmu(double v) { return -40 * exp(-v / .01) - 4.5 * exp(-v / .1); }

/* Thermal version: friction depends on the temperature of the rosin, which rises while the string
   slides and falls while it sticks. The table is built so that steady sliding gives mu(v). This is
   a one-state simplification of the published heat-flow model. */
#define NT 1024
static double yield_[NT + 1], hmax;
static void thermal_init(void) {
  double vc = P("VC", .742), v = 0;
  hmax = .345;
  for (int i = 0; i <= NT; i++) {
    double h = hmax * i / NT;
    while (v < 50 && mu(v) * v / (vc + v) < h) v += 1e-4 + v * 1e-3;
    yield_[i] = mu(v);
  }
}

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

/* Loss and stiffness of string i for a note at f0. The loss filter matches the measured Q at the
   fundamental and at 3 kHz; "stop" (0..1) adds the damping of the finger. */
static double qinv(int i, double f, double L, double stop) {
  double k = TAU / 2 * f / L; /* n pi / L with n = f / f0 */
  double b = EI[i] * k * k;
  return (TEN[i] * (LF[i] * (1 + 2 * stop) + LA[i] / (TAU * f)) + b * LB[i]) / (TEN[i] + b);
}
static void set_string(Str *s, int i, double f, double stop, double extra) {
  double len = .69 * mtof(OPEN[i]) / f; /* sounding length */
  double kf = f * len, sc = P("LOSS", 1);
  double q1 = qinv(i, f, kf, stop) + P("QF", .007) * stop + P("QO", .004) * (1 - stop), qh = qinv(i, 3000, kf, stop) * sc;
  s->g = exp(-TAU / 2 * (q1 + extra));
  double G = clampd(exp(-TAU / 2 * 3000 / f * (qh + extra)) / s->g, .02, .9995);
  s->a = pole_for(G, 3000);
  double Pd = FS / f, B = INH[i] * pow(.69 / len, 2) * P("STIFF", 1);
  double q = 1.5 * Pd * Pd * Pd * B / (4 * 9.8696), D = 1.0001 + 0 * q;
  D = cbrt(q); for (int k = 0; k < 4; k++) { D = fmax(D, 1.0); D -= (D * D * D - D - q) / (3 * D * D - 1); }
  s->c = (1 - D) / (1 + D); s->ad = 4 * D;
}

/* one oversampled step of the four strings; returns the force on the bridge */
static double strings(const double *f0, const double *vb, const double *N, const double *beta,
                      const double *fext, double noise) {
  double a[NS], b[NS], ta[NS], tb[NS], F = 0, sz = 0, tr = -P("TR", .867);
  for (int i = 0; i < NS; i++) {
    Str *s = &S[i];
    double Pd = FS / f0[i] - s->a / (1 - s->a) - s->ad, be = beta[i];
    double u = rd(s->nut, Pd - be * FS / f0[i]);
    for (int k = 0; k < 4; k++) { double y = s->c * (u - s->y[k]) + s->x[k]; s->x[k] = u; s->y[k] = y; u = y; }
    a[i] = -u;
    double x = rd(s->bri, be * FS / f0[i]);
    s->lp += (1 - s->a) * (x - s->lp);
    b[i] = -s->g * s->lp;
    F += 2 * s->Z * x; sz += s->Z;
    ta[i] = tb[i] = 0;
    if (N[i] > 0) s->tact = 20000; else if (s->tact) s->tact--;
    if (s->tact) {
      double Pt = FS / (f0[i] * 5.16), tl = P("TL", .654), td = (1 - tl) / tl; /* torsion: faster, damped */
      s->tlp1 += tl * (rd(s->tnut, clampd((1 - be) * Pt - td, 1, DL - 4)) - s->tlp1);
      s->tlp2 += tl * (rd(s->tbri, clampd(be * Pt - td, 1, DL - 4)) - s->tlp2);
      ta[i] = tr * s->tlp1; tb[i] = tr * s->tlp2;
    }
  }
  /* bridge velocity, with the strings' own load on it */
  double st = 0;
  for (int k = 0; k < NB; k++) st += gz1[k];
  double vbr = (st + gsum * F) / (1 + gsum * sz);
  F -= sz * vbr;
  for (int k = 0; k < NB; k++) {
    double y = gb0[k] * F + gz1[k];
    gz1[k] = gz2[k] - ga1[k] * y; gz2[k] = -gb0[k] * F - ga2[k] * y;
  }
  for (int i = 0; i < NS; i++) {
    Str *s = &S[i];
    b[i] += vbr;
    double vh = a[i] + b[i], th = ta[i] + tb[i], f = 0, sl = 0, y0 = 0;
    if (N[i] > 1e-6) {
      /* string, its torsion, and the give of the bow hair (10 kg/s) */
      double Y = 0.5 / s->Z + 0.5 / s->Zt + P("HAIR", .05);
      double D = vb[i] - vh - th, sg = D < 0 ? -1 : 1; D = fabs(D);
      double k = 1 + noise * (s->slip ? 1 : 0.25), W = Y * N[i] * k;
      if (P("THERMAL", 1) > .5) {
        double z = clampd(s->heat / hmax * NT, 0, NT - 1e-6); int j = (int)z;
        y0 = yield_[j] + (yield_[j + 1] - yield_[j]) * (z - j);
        sl = fmax(D - W * y0, 0);
      } else if (s->slip || D > W * 1.2) { /* largest root of sl + W mu(sl) = D, by Newton */
        sl = D - W * .35;
        for (int n = 0; n < 6 && sl > 0; n++) {
          double sp = 1 + W * dmu(sl);
          if (sp <= 1e-3) { sl = 0; break; }
          sl -= (sl + W * mu(sl) - D) / sp;
        }
        if (sl < 0) sl = 0;
      }
      f = sg * (D - sl) / Y; s->slip = sl > (P("THERMAL", 1) > .5 ? .02 : 1e-4);
      double fr = (D - sl) / (Y * N[i]), vc = P("VC", .742);
      double hk = 1 / (P("HC", 3e-5) * FS); /* implicit step of the heat balance */
      s->heat = (s->heat + hk * fr * sl) / (1 + hk * (vc + sl));
    } else { s->slip = 0; s->heat *= .9995; }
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
  for (int k = 0; k < NB; k++) {
    double w = TAU * BF[k] / FS, al = sin(w) / (2 * BQ[k]);
    gb0[k] = BY[k] * P("BODY", 1) * al / (1 + al); ga1[k] = -2 * cos(w) / (1 + al); ga2[k] = (1 - al) / (1 + al);
    gsum += gb0[k];
  }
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
enum { ARCO, SPICC, PIZZ, TREM, MART };
static int mode = ARCO;
static int held[16], heldv[16], nheld;
static int cur = -1, cs = 3, dir = -1, bowing;
static double pit[NS], pit0[NS], pit1[NS], gt[NS], gd[NS]; /* per string glide, in semitones */
static int fing[NS]; static double lift[NS];                /* finger down, time since release */
static double con[NS], con_t[NS], con_r[NS];               /* bow contact per string */
static double v1, v2, tau_v = .02, tnote = 9, nvel = .6, acc, trem_t, sp_len;
static double pz_t = 9, pz_a; static int pz_s;
static double tset, sw_a, sw_t = .05, idle = 9, vph, vibenv, dr_p, dr_v, dr_f, dr_r, vr;

static int pick_string(int note, int legato) {
  int hi = 0;
  for (int i = 0; i < NS; i++) if (note >= OPEN[i]) hi = i;
  /* stay on the string for small steps, as a player does in a melodic line */
  if (legato && note > OPEN[cs] && note - OPEN[cs] <= 9 && abs(note - cur) <= 4) return cs;
  return hi;
}

static void note_on(int note, int vel, int str, int isreturn) {
  int legato = cur >= 0 && mode != PIZZ && mode != SPICC && mode != MART;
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
      tau_v = P("TV", .009) * pow(0.11, v - .55); nvel = v; sp_len = 0.12 + 0.06 * (1 - v);
    }
  }
  if (legato && !isreturn) vibenv *= 0.45;
  tset = 0; cs = s; cur = note; bowing = mode != PIZZ;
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
  double k = TAU * rate * CR / SR;
  *s += k * (rnd() * sqrt(1.5 / k) - *s); return *s;
}

int main(int argc, char **argv) {
  FILE *dbg = argc > 1 ? fopen(argv[1], "wb") : 0;
  static char line[256]; int more = 1; double et = -1; char ev[32], a1[32]; double x1, x2; int nf = 0;
  double f0[NS] = {65, 98, 147, 220}, vb[NS] = {0}, N[NS] = {0}, beta[NS] = {.1, .1, .1, .1}, fext[NS] = {0};
  double f1[NS] = {0}, vb1[NS] = {0}, N1[NS] = {0}, be1[NS] = {0}, fx1[NS] = {0}, cf[NS], cv[NS], cn[NS], cb[NS], cx[NS], quiet = 0, dc = 0, betas = .1;
  body_init(); thermal_init();
  memcpy(cc, cc_t, sizeof cc);
  for (int i = 0; i < NS; i++) { S[i].Z = ZT[i]; S[i].Zt = ZT[i] * 2.6; pit[i] = pit1[i] = OPEN[i]; lift[i] = 9; }
  for (long n = 0;; n++) {
    double t = n / SR, dt = CR / SR;
    if (n % CR == 0) { /* ---------------- control block */
    memcpy(f1, f0, sizeof f0); memcpy(vb1, vb, sizeof vb); memcpy(N1, N, sizeof N);
    memcpy(be1, beta, sizeof beta); memcpy(fx1, fext, sizeof fext);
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
    if (mode == SPICC) vt *= 1.0 + .2 * nvel; else if (mode == MART) vt *= 1.0 + .8 * nvel;
    else { vt *= 1 + .35 * acc * exp(-tnote / .07); sw = sw_a * exp(-tnote / sw_t); }
    double goal = bowing ? dir * vt * (1 - sw) : 0;
    v1 += (goal - v1) * dt / tau_v; v2 += (v1 - v2) * dt / tau_v;

    /* Short strokes follow curves fitted to measured players (Demoucron 2010).
       Spiccato: half-sine speed; the bow lands and leaves while already moving.
       Martele: the bow pinches the string, then speed rises and falls while the force lets go. */
    double shape = 0;
    if (mode == SPICC) {
      v2 = v1 = bowing || tnote < sp_len ? dir * vt * (tnote < sp_len ? sin(TAU / 2 * tnote / sp_len) : 0) : 0;
      double u = tnote / (.95 * sp_len); /* force: lands as the bow starts to move */
      if (u > 0 && u < 1) shape = 1.25 * (.5 - .5 * cos(TAU * pow(u, .6)));
    } else if (mode == MART) {
      double tp = .018, T = .30, u = (tnote - tp) / T, q = tnote - tp;
      double sv = u <= 0 || u >= 1 ? 0 : u < .25 ? .5 - .5 * cos(TAU / 2 * u / .25) : .5 + .5 * cos(TAU / 2 * (u - .25) / .75);
      if (bowing) v2 = v1 = dir * vt * sv;
      double pinch = 1.2 + 1.2 * nvel;
      shape = q < 0 ? pinch : q < .11 ? .75 + (pinch - .75) * (.5 + .5 * cos(TAU / 2 * q / .11)) : .75;
      if (q > 0) shape *= 1 + .12 * exp(-q / .08) * sin(TAU * 13 * q);
      shape *= u > 1 ? .4 : 1; /* the resting bow damps the string */
    }

    /* contact point moves to the bridge when playing louder */
    double be = P("BE", .166) - 0.05 * cc[C_EXPR] + 0.10 * (0.5 - cc[C_POS]);
    betas = clampd(be * (1 + .02 * h * nfm), .05, .25);

    /* vibrato grows after the note starts; the finger rolls mostly below the note */
    vibenv += ((tnote > .12 || cur < 0 ? 1 : 0) - vibenv) * dt / .22;
    vr = (4.4 + 2.2 * cc[C_RATE]) * (1 + .06 * h * nr);
    vph += vr * dt; if (vph > 1) vph -= 1;
    double vd = 2 * cc[C_VIB] * vibenv * (1 + .15 * h * nv);
    double vib = 0.17 * vd * (sin(TAU * vph) + .12 * sin(2 * TAU * vph) - .25);

    /* Force relative to the largest one that keeps Helmholtz motion (Schelleng), so the string
       speaks at every dynamic; "press" goes from light and airy to hard-pressed. */
    double pr = P("PR", .155) * pow(2.1, cc[C_PRESS] - .5) * (1 + .05 * h * nfm);
    /* Starting the string takes more force than keeping it going (two minimum bow forces, Beigi and
       Conneely 2026): press at each note start, then relax. This also keeps the pitch true. */
    tset += dt;
    pr *= 1 + P("SETF", .9) * exp(-tset / P("SETT", .07));
    if (mode != SPICC && mode != MART) pr *= 1 + P("AC", .515) * acc * exp(-tnote / P("AT", .044));
    double vf = fmax(fabs(v2), P("VF", .85) * vt * (1 - .5 * sw));
    if (mode == SPICC || mode == MART) vf = .8 * vt;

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
      if (bowing && i == cs) p += .05 + .3 * fmax(0, cc[C_PRESS] - .5); /* players tune by ear: undo the flattening by the bow */
      if (stopped && i == cs) p += vib + .035 * h * np;
      f0[i] = mtof(p);
      if (n % (2 * CR) == 0) {
        /* a finger leaving the string damps it */
        set_string(&S[i], i, mtof(pit[i]), stopped, stopped && !fing[i] ? .02 : 0);
      }
      double st = con_r[i] * dt;
      con[i] += clampd(con_t[i] - con[i], -st, st);
      double c = con[i];
      if (mode == SPICC) c = i == cs ? shape : 0;
      else if (mode == MART) c *= shape;
      vb[i] = v2; beta[i] = betas;
      N[i] = c * pr * 2 * S[i].Z * vf / (betas * 0.5);
      fext[i] = 0;
      if (i == pz_s && pz_t < .02) { /* finger pulls the string for 12 ms, then lets go */
        beta[i] = .19;
        fext[i] = pz_a * (pz_t < .012 ? pow(sin(TAU / 4 * pz_t / .012), 2)
                        : pz_t < .0125 ? .5 + .5 * cos(TAU / 2 * (pz_t - .012) / .0005) : 0);
      } else if (i == pz_s && pz_t < 9 && mode == PIZZ) beta[i] = .19;
    }

    int any = bowing || pz_t < .1; for (int i = 0; i < NS; i++) any |= con[i] > 0;
    if (any) quiet = 0;
    } /* end of control block */

    /* --- sound --- */
    double l = 0, r = 0, F = 0;
    if (quiet < .5) { /* asleep half a second after the last string has died away */
      double u = (n % CR + 1.0) / CR;
      for (int i = 0; i < NS; i++) {
        cf[i] = f1[i] + (f0[i] - f1[i]) * u; cv[i] = vb1[i] + (vb[i] - vb1[i]) * u;
        cn[i] = N1[i] + (N[i] - N1[i]) * u; cb[i] = be1[i] + (beta[i] - be1[i]) * u;
        cx[i] = fx1[i] + (fext[i] - fx1[i]) * u;
      }
      double nz = rnd() * .5 * cc[C_NOISE];
      for (int k = 0; k < OS; k++) F += strings(cf, cv, cn, cb, cx, nz) / OS;
      dc += (F - dc) * TAU * 20 / SR;
      body(F - dc, &l, &r);
      quiet = fabs(F) < 2e-5 ? quiet + 1 / SR : 0;
    }
    float out[2] = {l, r}; fwrite(out, 4, 2, stdout);
    if (dbg) { float d[4] = {F, S[cs].slip, v2, N[cs]}; fwrite(d, 4, 4, dbg); }
  }
  return 0;
}
