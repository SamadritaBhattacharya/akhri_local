"""Mix the landing page's sound into frontend/public/sounds/landing.mp3. No Sarvam calls: it uses clips already in backend/audio.

pip install numpy scipy soundfile lameenc, then run in backend/: python make_landing_sound.py <folder with the recordings>
The recordings are from Wikimedia Commons, all CC0 or public domain:
  EditorFX1..4.wav  LL-Q1568 (hin)-EditorFX-(ek, do, teen, chaar).wav
  crowd.wav         360703 eguobyte large-crowd-medium-distance-stereo.wav
  emu.ogg           Sound of a MoHa 201 series electric multiple unit train, by Toshinori baba
  horn2.ogg         WABCO E2-B1.ogg, by HarveyHenkelmann
"""
import numpy as np,soundfile as sf,lameenc,os,sys
from scipy.signal import butter,sosfilt,resample_poly,fftconvolve
R=44100; rng=np.random.default_rng(3); A='audio/'
def load(f,mono=True):
    x,r=sf.read(f,always_2d=True); x=x.mean(1) if mono else x
    return resample_poly(x,R,r,axis=0) if r!=R else x
def filt(x,f,kind): return sosfilt(butter(3,f,kind,fs=R,output='sos'),x,axis=0)
def ring(x,f,kind): return filt(np.r_[x[-R:],x],f,kind)[R:]  # filters a loop without a click at the join
def trim(x,k=.12):
    e=np.convolve(abs(x),np.ones(400)/400,'same'); i=np.where(e>k*e.max())[0]; return x[max(0,i[0]-300):i[-1]+2500]
norm=lambda x,p=1:x*p/np.abs(x).max()
BPM=112; b=60/BPM; bar=4*b; BARS=20; N=int(BARS*bar*R)
bus={k:np.zeros((N,2)) for k in('drum','voice','chant','amb','fx')}
def put(k,x,t,vol=1,pan=0):
    """Wraps round the end, so the loop has no seam."""
    i=np.arange(len(x))+int(t*R); g=np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.41
    np.add.at(bus[k],i%N,(x[:,None]*g if x.ndim==1 else x)*vol)
T=lambda s:np.arange(int(s*R))/R
def dhol():
    t=T(.5); f=58+70*np.exp(-t*28); x=np.sin(2*np.pi*np.cumsum(f)/R)*np.exp(-t*8)+.35*np.sin(2*np.pi*2.3*np.cumsum(f)/R)*np.exp(-t*18)
    return np.tanh(1.8*(x+.5*filt(rng.standard_normal(len(t)),[250,1400],'band')*np.exp(-t*70)))
def tasha(v=1):
    t=T(.09); return v*(.5*np.sin(2*np.pi*(640+rng.uniform(-25,25))*t)*np.exp(-t*60)+.9*filt(rng.standard_normal(len(t)),[1600,6500],'band')*np.exp(-t*65))
def clap():
    t=T(.16); x=np.zeros(len(t)); n=filt(rng.standard_normal(len(t)),[900,3800],'band')
    for d in rng.uniform(0,.03,6): x+=n*np.exp(-np.clip(t-d,0,9)*48)*(t>d)*.4
    return x
def groove(n,vol=1,full=True):
    o=n*bar
    for s in (0,3,6,8,11,14): put('drum',dhol(),o+s*b/4+rng.normal(0,.004),vol*(.8 if s in(0,8) else .5))
    for s in range(16):
        acc=1 if s in(4,12) else .62 if s%4==2 else .3
        if full or acc>.5: put('drum',tasha(acc),o+s*b/4+rng.normal(0,.004),vol*.5,.35 if s%2 else -.25)
    if full:
        for s in (4,12): put('drum',clap(),o+s*b/4,vol*.45,rng.uniform(-.5,.5))
def roll(n,start=2,vol=.55):
    k=int((4-start)*6)
    for i in range(k): put('drum',tasha(.35+.65*i/k),n*bar+start*b+i*b/6,vol,.4*(-1)**i)
    for d in (3,3.5,3.75): put('drum',dhol(),n*bar+d*b,.6)
def wheels(n,vol):
    for beat in (0,2):
        for d in (0,.15,.42,.57):
            t=T(.09); put('fx',filt(rng.standard_normal(len(t)),[180,900],'band')*np.exp(-t*50)*np.minimum(1,t/.002),n*bar+beat*b+d*b,vol)
S=sys.argv[1].rstrip('/')+'/'  # folder with the recordings
W={n:[norm(trim(load(f'{S}{s}{n}.wav'))) for s in('EditorFX',) if os.path.exists(f'{S}{s}{n}.wav')] for n in range(1,5)}
print({n:len(v) for n,v in W.items()})
def shout(n,t,vol=1,people=16):
    for i in range(people):
        x=W[n][i%len(W[n])]; k=rng.choice([.74,.82,.9,1.,1.12,1.3])*rng.uniform(.96,1.04); y=np.interp(np.arange(0,len(x)-1,k),np.arange(len(x)),x); y=np.tanh(2.2*y); y=y*.32/np.sqrt((y**2).mean())
        on=np.argmax(np.abs(y)>.3)/R; put('chant',y,t-on+rng.normal(.012,.02),vol*rng.uniform(.6,1)/people**.6,rng.uniform(-.8,.8))
def chant(n,vol=1):
    for i in range(4):
        if W[i+1]: shout(i+1,n*bar+i*b,vol)
        else:
            for d in (0,.5): put('chant',clap(),n*bar+(i+d)*b,1.1); put('drum',dhol(),n*bar+(i+d)*b,.7)
def say(f,t,vol=.9): x=norm(trim(load(A+f+'.mp3'),.04)); put('voice',x,t,vol); print(f,round(len(x)/R,1),'s, bars',round(t/bar,1),'-',round((t+len(x)/R)/bar,1))
# --- the ride ---
h=load(S+'horn2.ogg'); e=np.convolve(abs(h),np.ones(2000)/2000,'same'); on=np.where(e>.08)[0][0]; H=norm(h[on:on+int(2.4*R)]); H[:800]*=np.linspace(0,1,800); H=H*np.minimum(1,np.arange(len(H))[::-1]/(.25*R))
short=H[:int(.45*R)]*np.minimum(1,np.arange(int(.45*R))[::-1]/(.06*R))
put('fx',short,0,.5,-.3); put('fx',H[:int(1.7*R)]*np.minimum(1,np.arange(int(1.7*R))[::-1]/(.3*R)),b*1.2,.55,-.2)
for n in range(BARS): wheels(n,.8)
groove(1,.5,False); say('con_start',1*bar)
for n in (3,4,5,6,7): groove(n)
roll(2); chant(4); chant(6)
for n in (5,7):
    for q in (0,1,2,2.5,3): put('chant',clap(),n*bar+q*b,.55)
def bell(f): t=T(1.1); return sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*4*k**.5) for k,a in((1,1),(2.01,.45),(2.98,.22)))
for i,f in enumerate((659,523,587,392)): put('voice',bell(f),8*bar+i*.27,.22)
for n in (8,9,10): groove(n,.5,False)
say('ann_1',8*bar+1.25); roll(11,0); put('fx',short,11*bar+2*b,.5,.4); put('fx',short,11*bar+3*b,.5,.4)
for n in (12,13,14,15): groove(n,1.08); chant(n,1.1)
for n in (16,17,18): groove(n,.5,False)
say('aunty_slow',16*bar); roll(19,0)
# ambience
def loop(x,skip):
    f=int(1.5*R); y=x[int(skip*R):int(skip*R)+N+f].copy(); w=np.linspace(0,1,f)[:,None]**.5; y[:f]=y[:f]*w+y[N:N+f]*w[::-1]; return y[:N]
bus['amb']+=norm(loop(load(S+'crowd.wav',False),4),.5)*.55
bus['amb']+=norm(ring(loop(load(S+'emu.ogg',False),110),[60,850],'band'),.5)*.5
# coach echo, ducking, master
n=int(.9*R); ir=rng.standard_normal((n,2))*np.exp(-np.arange(n)/R*7)[:,None]*.05
def echo(x,w): return x+w*np.stack([fftconvolve(np.r_[x[-n:,c],x[:,c]],ir[:,c])[n:n+N] for c in(0,1)],1)
v=bus['voice'].max(1); env=np.convolve(np.abs(bus['voice']).max(1),np.ones(9000)/9000,'same'); duck=1-.45*np.clip(env/.06,0,1)
m=ring(echo(bus['drum'],.5),65,'high')*.55*duck[:,None]+ring(echo(bus['chant'],.9),180,'high')*.75+bus['voice']*1.5+echo(bus['fx'],1.)*.5*(.6+.4*duck)[:,None]+ring(bus['amb'],110,'high')*1.3*(.6+.4*duck)[:,None]
m=np.tanh(m*1.5); m*=.89/np.abs(m).max()
for k,x in bus.items(): print(k,round(float(np.sqrt((x**2).mean())),3))
print('len',N/R,'rms per bar',[round(float(np.sqrt((m[int(i*bar*R):int((i+1)*bar*R)]**2).mean())),2) for i in range(BARS)],'seam',abs(m[0]-m[-1]).max().round(3))
enc=lameenc.Encoder(); enc.set_bit_rate(112); enc.set_in_sample_rate(R); enc.set_channels(2); enc.set_quality(2)
d=(np.r_[m,m[:R//2]]*32767).astype(np.int16); open('../frontend/public/sounds/landing.mp3','wb').write(enc.encode(d.tobytes())+enc.flush())
if len(sys.argv)>2: sf.write(sys.argv[2],m,R)
