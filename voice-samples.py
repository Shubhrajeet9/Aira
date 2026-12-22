import sys,ctypes as c,wave
sys.path.insert(0,'.voice-test')
import espeakng_loader as e
lib=e.load_library()
rate=lib.espeak_Initialize(2,0,str(e.Path(e.get_data_path()).parent).encode(),0)
assert rate>0
data=[]
@c.CFUNCTYPE(c.c_int,c.POINTER(c.c_short),c.c_int,c.c_void_p)
def callback(samples,n,events):
 if n:data.append(c.string_at(samples,n*2))
 return 0
lib.espeak_SetSynthCallback(callback)
lib.espeak_SetParameter(1,145,0)
for key,text in [('hi','हे आरिया, अगला गाना बजाओ'),('mixed','हे आरिया, वॉल्यूम कम करो'),('title','हे आरिया, केसरिया बजाओ')]:
 data.clear()
 assert lib.espeak_SetVoiceByName(b'hi')==0
 phrase=text.encode()
 assert lib.espeak_Synth(phrase,len(phrase)+1,0,1,0,1,None,None)==0
 audio=b''.join(data)
 print(rate,len(audio))
 with wave.open('aria-'+key+'.wav','wb') as w:
  w.setparams((1,2,rate,0,'NONE','NONE'))
  w.writeframes(bytes(2*rate*3)+audio+bytes(2*rate*2))
