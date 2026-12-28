"""strings.json: the measured values of the strings, per instrument, lowest string first.

    fetch.sh first; then, in the same folder: python strings.py      (numpy)

KN: Guettler's table (typed in). Percival 2013: tables 3.3 and 3.5, read from the text. M: Mansour 2016 (cello). BR: Desvages 2018 (bass).
"""
import json, re, numpy as np
KN=dict(violin=dict(L=.328,G=(196.,2.12,3.09,35.,51.1),D=(293.7,.92,1.63,34.3,60.6),A=(440.,.58,.75,48.3,62.7),E=(659.3,.38,.48,71.4,90.7)),
 viola=dict(L=.375,C=(130.8,4.95,6.31,47.6,60.7),G=(196.,2.20,2.81,47.6,60.7),D=(293.7,.98,1.25,47.6,60.7),A=(440.,.56,.92,60.6,100.2)),
 cello=dict(L=.69,C=(65.4,14.33,16.98,116.7,138.3),G=(98.,6.38,7.56,116.7,138.3),D=(146.9,2.94,3.57,121.,146.9),A=(220.,1.50,1.92,138.3,177.2)),
 bass=dict(L=1.06,E=(41.2,37.32,44.12,284.7,336.6),A=(55.,20.45,23.88,278.,324.7),D=(73.4,10.96,13.12,265.3,317.6),G=(98.,5.98,7.25,258.,312.8)))
t=open('percival.txt').read(); B={}; D={}
for i,s,n,f,b in re.findall(r'(violin|viola|cello)-([A-G])-(I+|IV|V)\s+([\d.]+)\s+([\d.]+)\s+[01]\.\d\d\s+\d\d\b',t): B.setdefault((i,s),[]).append(float(b)*1e-5)
for i,s,n,a,b in re.findall(r'(violin|viola|cello)-([A-G])-(I+|IV|V)\s+([\d.]+)\s+(0\.\d+)\s+0\.\d\d\s+(?:\([ab]\)\s+)?[\d.]+\s+[\d.]+\s+[\d.]+',t): D.setdefault((i,s),[]).append((float(a),float(b)))
M=dict(C=(1.46,131.5,6.20e-4,97.8e-6),G=(1.00,135.5,1.88e-4,28.7e-6),D=(.67,135.9,2.48e-4,37.9e-6),A=(.56,171.,3.26e-4,39.5e-6))   # Mansour 2016, cello
BR=dict(E=1.286,A=.95,D=.699,G=.518)                                # Desvages 2018: radius of the string, mm; steel core of half of it
out={}
for i,d in KN.items():
    L=d['L']; out[i]=dict(length=L,strings=[])
    for s,(f,r0,r1,t0,t1) in ((k,v) for k,v in d.items() if k!='L'):
        r=(r0+r1)/2e3; T=r*(2*L*f)**2; Z=np.sqrt(T*r); q=dict(name=s,f0=f,density=[r0,r1],tension=[t0,t1],impedance=[round(1e-3*2*L*f*r0,3),round(1e-3*2*L*f*r1,3)],middle=dict(tension=round(T,1),impedance=round(Z,3)))
        if (i,s) in B:
            b=B[i,s]; q['inharmonicity']=[min(b),max(b)]; m=float(np.median(b)); q['middle'].update(inharmonicity=m,EI=float('%.3g'%(m*T*L*L/np.pi**2)))
        if (i,s) in D: q['decay_B1_B2']=[list(x) for x in D[i,s]]
        if i=='cello': q['mansour']=dict(zip(('impedance','tension','EI','inharmonicity'),M[s]))
        if i=='bass':
            EI=200e9*np.pi*(BR[s]*.5e-3)**4/4; q['middle'].update(EI=float('%.3g'%EI),inharmonicity=float('%.3g'%(np.pi**2*EI/(T*L*L))))
        out[i]['strings'].append(q); print(i,s,'Z %.3f T %.0f B %.1fe-5 EI %.2e'%(Z,T,1e5*q['middle'].get('inharmonicity',0),q['middle'].get('EI',0)),'n',len(B.get((i,s),[])),len(D.get((i,s),[])), ('Mansour B %.1fe-5'%(1e5*M[s][3]) if i=='cello' else ''))
json.dump(out,open('strings.json','w'),indent=1)
