import sys
sys.path.insert(0,'.deps')
import numpy as n, wave, random as r
from PIL import Image,ImageDraw,ImageFilter
r.seed(3)
n.random.seed(4)
for i,colors in enumerate(['68445e f79a74 ffe5ac a85050 171527','19142f 764d91 f48376 221130 0b0c1f','072438 236479 98d5cd 194856 041821','742a22 ef6132 ffc771 853a2b 210d19','142024 426155 eed19d 2c4239 081816','1b2345 597cca ffc3be 33497b 111630','51172d c85470 f8c590 922942 300e21','312a46 8679b4 e2c5ee 473e72 171129','263448 618da3 f2cca5 384150 151827']):
 w,h=(2400,840) if not i else (800,800)
 a,b,c,d,e=[n.array(list(bytes.fromhex(x))) for x in colors.split()]
 X,Y=n.meshgrid(n.arange(w)/w,n.arange(h)/h)
 x=.735 if not i else .5
 D=n.hypot((X-x)*w/h,Y-.435)
 def mix(p,q,t):return p+(q-p)*n.clip(t,0,1)[...,None]
 M=mix(mix(a,b,Y*2.2),c,Y*2-0.5)
 M=mix(M,c,n.exp(-D*4))
 if i in [2,6]:
  M=mix(a,e,Y)
  for j in range(95):
   t=j/95
   z=.48+.47*t+.21*n.sin(X*5+2*t)+.12*n.cos(8*X-2*t)
   M=mix(M,mix(b,c,n.array(t)),n.exp(-abs(Y-z)*480))
 elif i==3:
  M=mix(a,c,(X+Y)/2)
  M=mix(M,e,D<.303)
  M=mix(M,b,n.exp(-abs(D-.31)*80))
  for j in range(28):
   M[Y>.5+j*.02]=mix(M,e,.0)[Y>.5+j*.02] if False else M[Y>.5+j*.02]
   M[(abs(Y-.5-j*.02)<.002+j*.00022)&(D<.305)]=b
 else:
  if i!=4:M[D<(.17 if i==0 else .115)]=[255,239,190]
  for j in range(8):
   z=.46+j*.072+.065*n.sin(X*10+j*2)+.05*n.cos(X*17-j)
   for k in [9,22,61,150,480,1200]:
    z+=n.interp(n.arange(w),n.linspace(0,w,k),n.random.randn(k))*.125/k**.53
   if i==4 or (i==0 and j>=5):
    z-=n.random.exponential(.008,w)
   T=mix(d,e,n.array(j/7))
   M=mix(M,T,(Y>z)*(.39+j*.085))
   M=mix(M,c,(Y>z)*n.clip((Y-z)*1.4,0,.22)*(1-j/7))
 if not i:
  M=mix(M,[21,17,27],n.clip(1-X*1.51,0,1)**1.3)
  M=mix(M,[18,16,26],Y**5*.65)
 im=Image.fromarray(n.clip(M+n.random.randn(h,w,1)*5,0,255).astype('uint8'))
 if i in [0,1,4,5]:
  draw=ImageDraw.Draw(im)
  for j in range(9):
   u=r.randint(int(w*x)-350,int(w*x)-85);v=r.randint(120,295);s=r.randint(6,16)
   draw.line([(u-s,v-4),(u-4,v-3),(u,v),(u+4,v-5),(u+s,v-8)],fill='#372536',width=2)
 im.save(f'public/{i}.jpg',quality=92)
for i in range(8):
 sr=32000
 beat=60/[84,76,96,68,90,78,105,71][i]
 t=n.arange(round(sr*beat*96))/sr
 y=n.zeros_like(t)
 for j in range(24):
  root=[0,-5,-3,-7][(j+i)%4]+i-4
  for step,note in enumerate([-12,0,7,11,16,19,23]):
   start=int((j*4+[0,0,0,.5,1,2,3][step])*beat*sr)
   u=t[:min(len(t)-start,int(sr*beat*6))]
   f=220*2**((root+note)/12)
   y[start:start+len(u)]+=(n.sin(6.283*f*u)+.42*n.sin(6.29*f*u))*n.exp(-u*(.85 if step<4 else 2.8))*(1-n.exp(-u*(6 if step<4 else 90)))*n.minimum(1,(u[-1]-u)*6)
 z=t%(2*beat)
 y+=.65*n.sin(310*z-3*n.exp(-60*z))*n.exp(-13*z)+.055*n.random.randn(len(y))*n.exp(-50*(t%(beat/2)))
 y*=n.clip((t[-1]-t)/3,0,1)
 with wave.open(f'test-fixtures/{i+1}.wav','wb') as out:
  out.setparams((1,2,sr,0,'NONE','NONE'))
  out.writeframes((y*24000/max(abs(y))).astype('<i2').tobytes())
