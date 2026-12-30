"""notes.json: level of each partial of 1089 recorded bowed notes (University of Iowa Musical Instrument Samples).

    fetch.sh first; then, in the same folder: python notes.py      (numpy)

Each file is a scale on one string: it is cut into notes, and only the notes that follow the scale are kept.
A partial lost in the noise of the recording is null, and those after the last one heard are left out. They are lost, not
absent: to use only the ones that are heard is to believe that the instrument is brighter than it is.
"""
import sys, json, re, struct, numpy as np
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def midi(s): return 12*(int(s[-1])+1)+N[s[0]]+(-1 if 'b' in s[1:-1] else 1 if '#' in s else 0)
def aiff(p):
    b=Path(p).read_bytes(); i=12; ch=bits=sr=0; x=None
    while i+8<=len(b):
        k,n=b[i:i+4],struct.unpack('>I',b[i+4:i+8])[0]; d=b[i+8:i+8+n]
        if k==b'COMM':
            ch,_,bits=struct.unpack('>hIh',d[:8]); e,m=struct.unpack('>HQ',d[8:18]); sr=m*2.**(e-16383-63)
        if k==b'SSND': x=d[8:]
        i+=8+n+(n&1)
    if bits==16: y=np.frombuffer(x[:len(x)//2*2],'>i2')/32768.
    else: r=np.frombuffer(x[:len(x)//3*3],np.uint8).reshape(-1,3).astype(np.int32); y=((r[:,0]<<24|r[:,1]<<16|r[:,2]<<8)>>8)/8388608.
    return y[:len(y)//ch*ch].reshape(-1,ch).mean(1), sr
def one(p):
    m=re.search(r'\.sul([A-G])',p); s=m[1]; dyn=re.search(r'\.(pp|mf|ff)\.',p)[1]; g=re.search(r'\.([A-G]b?\d)([A-G]b?\d)?\.aiff?$',p)
    if not g: return p,None,[]
    lo=midi(g[1]); hi=midi(g[2]) if g[2] else lo
    x,sr=aiff(p); h=int(.02*sr); e=np.sqrt(np.maximum(1e-14,(x[:len(x)//h*h].reshape(-1,h)**2).mean(1))); L=20*np.log10(e)
    floor=np.percentile(L,5); on=L>max(floor+12,L.max()-34); seg=[]; i=0
    while i<len(on):
        if on[i]:
            j=i
            while j<len(on) and on[max(0,j-6):j+7].any(): j+=1
            if (j-i)*.02>.5: seg.append((i,j))
            i=j
        else: i+=1
    # two notes in a row without a silence: cut at the deepest dip, as long as that gives notes of a usual length
    n=hi-lo+1
    while seg and len(seg)<n:
        d=[b-a for a,b in seg]; k=int(np.argmax(d)); a,b=seg[k]
        if d[k]<1.45*np.median(d) or d[k]<60: break
        u,v=a+(b-a)//4,b-(b-a)//4; c=u+int(np.argmin(np.convolve(L,np.ones(3)/3,'same')[u:v])); seg[k:k+1]=[(a,c),(c,b)]
    out=[]
    for a,b in seg:
        u=int(sr*.02*(a+.3*(b-a))); v=int(sr*.02*(a+.7*(b-a))); y=x[u:v]
        if len(y)<.2*sr: continue
        nf=1<<int(np.ceil(np.log2(len(y)*4))); S=np.abs(np.fft.rfft(y*np.hanning(len(y)),nf))**2; df=sr/nf
        best=(-1e9,0,0)
        for n in range(lo-1,hi+2):
            for c in np.arange(-50,50,4.):
                f=440*2**((n-69+c/100)/12); k=[int(round(f*q/df)) for q in range(1,13) if f*q<sr/2.2]
                odd=[int(round(f*(q+.5)/df)) for q in range(1,12) if f*(q+.5)<sr/2.2]
                w=max(1,int(f*.008/df)); v_=np.mean([np.log(1e-12+S[max(0,z-w):z+w+1].max()) for z in k])-np.mean([np.log(1e-12+S[max(0,z-w):z+w+1].max()) for z in odd])
                if v_>best[0]: best=(v_,n,f)
        f0=best[2]; P,lost=[],[]
        for q in range(1,101):
            z=f0*q/df; w=max(2,int(f0*.03*min(q,8)/df*.6)); h=f0*.5/df
            if z*df>16000 or z*1.03*df>sr/2: break
            power=lambda c:S[int(c)-w:int(c)+w+1].sum()
            P.append(power(z)); lost.append(power(z)<4*min(power(z-h),power(z+h)))     # 6 dB over what is between two partials
        P=np.array(P)/sum(P[:40]); last=max([k for k,v in enumerate(lost) if not v],default=0)
        e=(np.geomspace(2000,16000,10)/df).astype(int); T=[S[i:j].sum()/S[int(f0*.7/df):].sum() for i,j in zip(e[:-1],e[1:])]     # all that sounds, partials and hiss
        out.append(dict(string=s,dyn=dyn,midi=best[1],f0=round(f0,1),sec=round((b-a)*.02,1),level=round(float(20*np.log10(np.sqrt((y**2).mean()))),1),
                        partials=[None if u else round(float(v),1) for u,v in zip(lost[:last+1],10*np.log10(np.maximum(P,1e-14)))],treble=[round(float(v),1) for v in 10*np.log10(np.maximum(T,1e-14))],conf=round(float(best[0]),1)))
    # the file is a chromatic scale going up: keep the longest rising run of pitches (a note cut in two: its longer part)
    raw=len(out); out=[q for q in out if q['conf']>2. and lo<=q['midi']<=hi]
    best=[]
    for i,q in enumerate(out):
        c=max((best[j] for j in range(i) if out[j]['midi']<q['midi']),key=lambda t:t[0],default=(0,[])); best.append((c[0]+1+min(q['sec'],3)/10,c[1]+[i]))
    keep=max(best,key=lambda t:t[0])[1] if best else []; out=[out[i] for i in keep]
    for q in out: q['raw']=raw
    return p,hi-lo+1,out
if __name__=='__main__':
    res={}; bad=[]
    for ins in ('violin','viola','cello','bass'):
        fs=sorted(map(str,Path('aiff/'+ins).glob('*.aif*')))
        with ProcessPoolExecutor(4) as e: r=list(e.map(one,fs))
        L=[]; want=got=0
        for p,n,o in r:
            if n is None: bad.append((p.split('/')[-1],'name')); continue
            want+=n; got+=len(o); L+=o
            if len(o)<.7*n: bad.append((p.split('/')[-1],n,len(o)))
        for q in L: q.pop('raw',None); q.pop('conf',None)
        res[ins]=L; cents=[1200*np.log2(q['f0']/(440*2**((q['midi']-69)/12))) for q in L]
        print(ins,'%d of %d notes named by the files; midi %d-%d; tuning %+.0f cents, 90%% within %.0f; per loudness'%(got,want,min(q['midi'] for q in L),max(q['midi'] for q in L),np.median(cents),np.percentile(np.abs(cents-np.median(cents)),90)),{d:sum(q['dyn']==d for q in L) for d in ('pp','mf','ff')})
    print(len(bad),'files with less than 70 % of their notes:',bad[:40]); json.dump(res,open('notes.json','w'),separators=(',',':'))
