"""Turns the GenExpr used here into C, so that the device's own code runs outside Max.

Only the subset engine.genexpr uses. Everything is a double, as gen~'s signals. Refuses what would
behave differently in gen~: whole-number constants in arithmetic, reading a History after writing
it in the same sample, using a variable outside the block that made it, names gen~ keeps, and the
ways of writing peek() that Max 9.1.4 was not seen to compile (see check_peeks).
"""
import re

RESERVED = set("""abs absdiff accum acos acosh add and asin asinh atan atan2 atanh atodb bool buffer cartopol
ceil change channels clamp clip codebox constant cos cosh counter cycle data dbtoa dcblock degrees degtorad delay
delta dim div e E elapsed eq eqp exp exp2 expr f fastcos fastexp fastpow fastsin fasttan fixdenorm fixnan float floor
fold fract ftom gate gen gt gte gtep gtp halfpi history hypot i in int interp invpi isdenorm isnan latch ln ln10
ln2 log log10 log2 lookup lt lte ltep ltp max maximum mc_channel min minimum minus mix mod mstosamps mtof mul
nearest neg neq noise not or out param pass peek phasewrap phasor phi pi plusequals poke poltocar pow r radians
radtodeg rate rdiv receive rmod round rsub s sah sample samplerate sampstoms scale selector send setparam sign sin
sinh slide smoothstep splat sqrt step sub switch t60 t60time tan tanh train triangle trunc twopi vectorsize voice
wave wrap xor""".split())
FUNCS = set("abs clamp cos exp exp2 floor max min noise peek poke pow sin sqrt".split())
# coefficients, written in the setup sample only, which makes no sound
SETUP = re.compile(r"gsum|(g[cab]|m[lrab])\d+|hk|tonek|kfall|khigh")
CONSTS = set("pi twopi halfpi samplerate".split())


def check_peeks(code):
    """Cello 1.0 as first built had peek() in 'else if' conditions, and the same peek in a block then
    again after it. Max refused it ("codebox: variable peek_8370 is not defined"), and 0.9, which
    compiles, had neither. So: no peek in any condition, and none repeated after the block that made
    it first."""
    errors, stack, closed = [], [set()], [set()]
    for s in re.findall(r"[^;{}]*[;{}]", re.sub(r"for \(([^;]*);([^;]*);", r"for (\1,\2,", code)):
        s = s.strip()
        found = re.findall(r"peek\((?:[^()]|\([^()]*\))*\)", s)
        if found and (s.endswith("{") or "?" in s):
            errors.append("peek in a condition: " + s[:100])
        for f in found:
            if f in closed[-1]:
                errors.append("peek made in a block, then again after it: " + s[:100])
            stack[-1].add(f)
        if s.endswith("{"):
            stack.append(set()); closed.append(set())
        elif s.endswith("}"):
            inner = stack.pop() | closed.pop()
            closed[-1] |= inner
    return errors


def translate(code, ring):
    params, hist, data, body = {}, {}, {}, []
    for stmt in re.finditer(r"\b(Param|History|Data) (\w+)\(([^)]*)\);", code):
        kind, name, args = stmt.groups()
        first = float(args.split(",")[0])
        (params if kind == "Param" else hist if kind == "History" else data)[name] = first
    code = re.sub(r"\b(Param|History|Data) (\w+)\(([^)]*)\);", "", code)
    errors = check_peeks(code)
    names = set(params) | set(hist) | set(data)
    for n in names & RESERVED:
        errors.append("reserved name " + n)
    for m in re.finditer(r"(?<![\w.])(\d+)(?![\w.])", code):
        errors.append("whole number near: " + code[max(0, m.start() - 30):m.end() + 20].replace("\n", " "))
    scopes, out, written = [set()], [], set()
    blocks, last = [], (set(), set())    # what was written before each open block, and in the branches beside it
    # a reading of a History after its write: looked for in text order, which is how gen~ runs it
    tokens = re.split(r"([{};])", code)
    paren = 0; stmt = ""
    pieces = []
    for t in tokens:             # split statements, keeping "for (a; b; c)" whole
        stmt += t
        if t in "{};" and t and stmt.count("(") == stmt.count(")"):
            pieces.append(stmt); stmt = ""
    pieces.append(stmt)
    pending = []
    for p in pieces:
        s = p.strip()
        assigns = re.findall(r"(?:^|[(;]\s*|\)\s*)(\w+)\s*\+?=(?!=)", re.sub(r"[<>!=]=", "##", s))
        opening, closing = s.endswith("{"), s.endswith("}")
        target = assigns[0] if assigns else None
        used = re.findall(r"(?<![\w.])([A-Za-z_]\w*)", s)
        decl = ""
        reads = used[1:] if (target and not opening) else used
        for u in reads:
            if u in ("if", "else", "for", "while") or u in FUNCS or u in CONSTS or u in names or re.fullmatch(r"(out|in)\d", u):
                if u in hist and u in written and not SETUP.fullmatch(u):
                    errors.append("History %s read after its write: %s" % (u, s[:80]))
                continue
            if opening and target == u:
                continue
            if not any(u in sc for sc in scopes):
                errors.append("%s read before it exists here: %s" % (u, s[:80]))
        if target:
            if target in params:
                errors.append("param written: " + target)
            elif target in hist:
                pending.append(target)
            elif target not in names and not re.fullmatch(r"out\d", target) and not any(target in sc for sc in scopes):
                if target in RESERVED:
                    errors.append("reserved name " + target)
                if opening:
                    s = s.replace(target, "double " + target, 1)
                    pend_scope = target
                else:
                    scopes[-1].add(target); s = "double " + s
        for h in pending:
            written.add(h)
        pending = []
        if opening:
            scopes.append({target} if target else set())
            before, beside = last if s.startswith("else") else (set(written), set())
            blocks.append((before, beside)); written = set(before)
        if closing:
            scopes.pop()
            before, beside = blocks.pop(); written |= beside; last = (before, set(written))
        out.append(s)
    text = "\n".join(out)
    text = re.sub(r"\bpeek\((\w+), ", r"PEEK(\1, ", text)
    text = re.sub(r"\bpoke\((\w+), ", r"POKE(\1, ", text)
    for a, b in (("abs", "fabs"), ("max", "fmax"), ("min", "fmin")):
        text = re.sub(r"\b%s\(" % a, b + "(", text)
    if errors:
        raise SystemExit("not safe GenExpr:\n  " + "\n  ".join(errors[:40]))
    c = ["static double samplerate = 48000, out1, out2, out3, out4, out5;"]
    c += ["static double %s = %r;" % kv for kv in list(params.items()) + list(hist.items())]
    c += ["static double %s[%d];" % (n, int(d)) for n, d in data.items()]
    slots = [n for n in params if re.fullmatch(r"ev\d+", n)]
    c.append("static double *ring[] = {%s};" % ", ".join("&" + n for n in slots))
    c.append("static struct { const char *n; double *v; } PAR[] = {%s};" % ", ".join('{"%s", &%s}' % (n, n) for n in params))
    c.append("#define NPAR %d\n#define NRING %d" % (len(params), len(slots)))
    c.append("static inline void sample_(void) {\n%s\n}" % text)
    return "\n".join(c)
