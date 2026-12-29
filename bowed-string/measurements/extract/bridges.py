"""bridges.json: the resonances of the bridge (frequency, Q, peak) of the four instruments.

    fetch.sh first; then, in the same folder: python bridges.py      (numpy, scipy, pymupdf, pillow, poppler)

Violin, viola, cello: the curves of figures 6-8 of Maestre, Scavone and Smith 2013 are vector drawings, read point by
point. Double bass: the lowest curve of figure 4 of Askenfelt 1982, read off the scan; its scale is relative.
"""
import json, subprocess
import fitz, numpy as np
from PIL import Image
from scipy.optimize import least_squares
from scipy.signal import find_peaks

d=fitz.open('dl/maestre/a.pdf'); out={}
def H(f,f0,q): return 1/(1+1j*q*(f/f0-f0/f))
for name,pg,x0,x1,xd,y100,y20 in (('violin',6,330,545,381,136.5,57.5),('viola',7,75,290,126,137.5,57.5),('cello',7,330,545,381,138,57.5)):
    pts=[]
    for x in d[pg-1].get_drawings():
        r=x['rect']
        if r.x0<x0 or r.x1>x1 or r.y0<45 or r.y1>146 or len(x['items'])<290: continue
        pts+=[(p.x,p.y) for it in x['items'] if it[0]=='l' for p in it[1:3]]
    X=np.array(sorted(set(pts))); f=10**(1+(X[:,0]-xd)/52.7); y=-20-(X[:,1]-y20)*80/(y100-y20)
    g=np.geomspace(max(f.min(),100),6000,1200); yy=np.interp(g,f,y); lin=10**(yy/20)
    pk,pr=find_peaks(yy,prominence=.6); pk=pk[np.argsort(-pr['prominences'])][:16]
    f0=np.sort(g[pk]); f0=np.concatenate([f0,np.geomspace(250,5000,16-len(f0)+1)[1:]]) if len(f0)<16 else f0
    # peaks that the picker missed are filled in where the spacing is widest
    n=len(f0); p0=np.concatenate([np.log(f0),np.log(np.full(n,25.)),np.log(np.interp(f0,g,lin)*.7)])
    def model(p): a,b,c=np.split(p,3); return sum(np.exp(c[i])*H(g,np.exp(a[i]),np.exp(b[i])) for i in range(n))
    def err(p): return (20*np.log10(abs(model(p)))-yy)
    s=least_squares(err,p0,bounds=(np.concatenate([p0[:n]-.12,np.full(n,np.log(4)),np.full(n,np.log(1e-4))]),np.concatenate([p0[:n]+.12,np.full(n,np.log(120)),np.full(n,np.log(1))])),max_nfev=150,loss='soft_l1')
    a,b,c=np.split(np.exp(s.x),3); o=np.argsort(a); e=err(s.x)
    out[name]=dict(BF=[round(v,1) for v in a[o]],BQ=[round(v,1) for v in b[o]],BY=[round(v,4) for v in c[o]])
    print(name,'error of the fit: rms %.1f dB (100 Hz-6 kHz), %.1f dB below 1 kHz'%(np.sqrt((e**2).mean()),np.sqrt((e[g<1000]**2).mean())))
    print('  ',' '.join('%.0f/%.0f/%.3f'%(a[i],b[i],c[i]) for i in o))

# ---------------------------------------------------------------- double bass
subprocess.run('pdftoppm -r 300 -f 11 -l 11 -gray -png dl/askenfelt/a.pdf f4', shell=True, check=True)
Image.open('f4-11.png').rotate(90, expand=True).save('f4r.png')
a=np.array(Image.open('f4r.png').convert('L'))<128          # 300 dpi; figures below are in these pixels
X={50:670,100:882,200:1082,500:1352,1000:1552,2000:1750}; lx=np.array(list(X.values())); lf=np.log(list(X))
c=np.polyfit(lx,lf,1); print('frequency scale: worst error %.1f %%'%(100*max(abs(np.exp(np.polyval(c,lx)-lf)-1))))
y0,y1,line,per=2300,2815,2388,111.                                  # inside of the frame, the reference line, 10 dB
grid=[670,882,1082,1352,1552,1750]; f=[]; top=[]; bot=[]; prev=2660
for x in range(604,1772):
    if min(abs(x-g) for g in grid)<5: continue
    col=np.nonzero(a[y0:y1,x])[0]+y0
    col=col[abs(col-line)>5]
    if 660<x<830: col=col[col>2436]                                  # the label A0 = 60 Hz
    if x>876: col=col[col>2398]                                      # labels, and nothing of the curve is above
    if not len(col): continue
    runs=np.split(col,np.nonzero(np.diff(col)>3)[0]+1); runs=[r for r in runs if len(r)>2]
    if not runs: continue
    r=min(runs,key=lambda r:max(0,r[0]-prev,prev-r[-1])-.05*len(r)); prev=r.mean()
    f.append(np.exp(np.polyval(c,x))); top.append(-(r[0]-line)/per*10); bot.append(-(r[-1]-line)/per*10)
f,top,bot=map(np.array,(f,top,bot)); mid=(top+bot)/2
pk,_=find_peaks(top,prominence=2.5); print('peaks:',' '.join('%.0f(%.0f)'%(f[i],top[i]) for i in pk))
y=mid
g=np.geomspace(50,2050,900); yy=np.interp(g,f,y); lin=10**(yy/20)
pk,pr=find_peaks(yy,prominence=1.5); pk=np.sort(pk[np.argsort(-pr['prominences'])][:15]); f0=np.append(g[pk],1200.); n=len(f0)
H=lambda f0,q:1/(1+1j*q*(g/f0-f0/g))
p0=np.concatenate([np.log(f0),np.log(np.full(n,25.)),np.log(np.interp(f0,g,lin)*.8)]); p0[2*n-1]=np.log(4)
mod=lambda p:sum(np.exp(p[2*n+i])*H(np.exp(p[i]),np.exp(p[n+i])) for i in range(n))
e=lambda p:20*np.log10(abs(mod(p)))-yy
s=least_squares(e,p0,bounds=(np.concatenate([p0[:n]-.1,np.full(n,np.log(1.5)),np.full(n,np.log(1e-3))]),np.concatenate([p0[:n]+.1,np.full(n,np.log(120)),np.full(n,np.log(4))])),loss='soft_l1',max_nfev=200)
a,b,q=np.split(np.exp(s.x),3); o=np.argsort(a); print('rms error %.1f dB'%np.sqrt((e(s.x)**2).mean()),' '.join('%.0f/%.0f/%.2f'%(a[i],b[i],q[i]) for i in o))
out['bass']=dict(BF=[round(v,1) for v in a[o]],BQ=[round(v,1) for v in b[o]],BY=[round(v,4) for v in q[o]],relative=True)
json.dump(out,open('bridges.json','w'),indent=1)
