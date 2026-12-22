#!/usr/bin/env python3
"""Background music for our Shorts, made by code (no outside track, so no copyright problem).
    python3 tools/short_music.py OUT.wav SECONDS [SEED]
A soft pad, bass, arpeggio and a light beat; SEED moves the key so weekly videos don't all sound the same."""
import sys, numpy as np, wave
out_path, T = sys.argv[1], float(sys.argv[2]); seed = int(sys.argv[3]) if len(sys.argv) > 3 else 0
np.random.seed(seed)
sr=44100; bpm=100; beat=60/bpm; n=int(sr*T); t=np.arange(n)/sr
out=np.zeros((n,2))
def f(m): return 440*2**((m-69)/12)
prog=[[m + (seed % 5) - 2 for m in c] for c in [[57,60,64],[53,57,60],[48,52,55],[55,59,62]]]  # Am F C G, moved by the seed
bar=4*beat
def env(L,a=0.01,r=0.3):
    e=np.ones(L); A=int(a*sr); R=int(r*sr); e[:A]=np.linspace(0,1,A); e[-R:]*=np.linspace(1,0,R); return e
def add(start,dur,sig,pan=0.5,g=1):
    i=int(start*sr); L=min(len(sig),n-i)
    if L<=0: return
    out[i:i+L,0]+=sig[:L]*g*(1-pan)*2; out[i:i+L,1]+=sig[:L]*g*pan*2
nb=int(T/bar)+1
for b in range(nb):
    ch=prog[b%4]; s=b*bar; L=int(bar*sr); tt=np.arange(L)/sr
    for k,m in enumerate(ch):  # pad
        sig=sum(np.sin(2*np.pi*f(m)*tt*(1+d))*0.33 for d in (-0.003,0,0.003))
        add(s,bar,sig*env(L,0.4,0.6),0.3+0.2*k,0.05)
    bl=int(beat*sr*0.9); tb=np.arange(bl)/sr  # bass
    for q in range(4):
        sig=np.sin(2*np.pi*f(ch[0]-24)*tb)+0.3*np.sin(2*np.pi*f(ch[0]-12)*tb)
        add(s+q*beat,beat,sig*env(bl,0.005,0.2)*np.exp(-tb*2),0.5,0.10)
    if b>=1:
      for q in range(8):  # arpeggio
        m=ch[[0,1,2,1,0+12-12,2,1,2][q]]+12+(12 if q in(3,6) else 0)
        al=int(beat/2*sr); ta=np.arange(al)/sr
        sig=(np.sin(2*np.pi*f(m)*ta)+0.2*np.sin(4*np.pi*f(m)*ta))*np.exp(-ta*6)
        add(s+q*beat/2,beat/2,sig*env(al,0.003,0.05),0.3+0.4*(q%2),0.06)
    if b>=2:
      for q in range(4):  # kick + hat
        kl=int(0.25*sr); tk=np.arange(kl)/sr
        add(s+q*beat,0.25,np.sin(2*np.pi*(50+80*np.exp(-tk*30))*tk)*np.exp(-tk*12),0.5,0.18)
        hl=int(0.05*sr); add(s+q*beat+beat/2,0.05,np.random.randn(hl)*np.exp(-np.arange(hl)/sr*80),0.6,0.025)
out[:int(sr*1)]*=np.linspace(0,1,int(sr*1))[:,None]; out[-int(sr*2.5):]*=np.linspace(1,0,int(sr*2.5))[:,None]
out/=np.abs(out).max()*1.12
w=wave.open(out_path,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out*32767).astype('<i2').tobytes()); w.close()
