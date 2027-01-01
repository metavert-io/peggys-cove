"""Lays out what tools/come.mjs took and measures it: python tools/come.py <its folder> <out.jpg> [seconds ...]
Rows: seconds since the page was alive; columns: the opening view, left, behind, right; and how much of its last picture's pattern each view holds in the rock (the lower part). After OFF=1: rows of what one saw on the way, beside the same place with everything there."""
import json,sys,numpy as np
from PIL import Image,ImageDraw
import cv2
d,out=sys.argv[1:3];J=json.load(open(d+'/come.json'));S=J['shots'];OFF=any(x[1]=='w' for x in S);R=[[x,[x[0],'f',x[2].replace('-w','-f')]] for x in S if x[1]=='w'] if OFF else [S[i:i+4] for i in range(0,len(S)-len(S)%4,4)]
want=[float(x) for x in sys.argv[3:]] or [r[0][0] for r in R];pick=[min(R,key=lambda r:abs(r[0][0]-w)) for w in want]
L=lambda f:cv2.cvtColor(cv2.imread(f'{d}/{f}'),cv2.COLOR_BGR2GRAY).astype('f4')
band=lambda a,s,b:cv2.GaussianBlur(a,(0,0),s)-cv2.GaussianBlur(a,(0,0),b)
last=[L(x[2]) for x in R[-1]]
print('  s    pattern strength as a share of the last picture (coarse 4-20 points | fine 1-4 points), likeness of the coarse pattern; columns: opening, left, behind, right')
for r in R:
    t=[]
    for k,x in enumerate(r):
        if OFF and k: continue
        a,b=L(x[2]),L(r[1][2]) if OFF else last[k];m=np.zeros(a.shape,bool);m[int(a.shape[0]*.62):]=1
        A,B=band(a,4,20)[m],band(b,4,20)[m];p,q=band(a,1,4)[m],band(b,1,4)[m]
        t.append('%3.0f|%3.0f %.2f'%(100*A.std()/B.std(),100*p.std()/q.std(),np.corrcoef(A,B)[0,1]))
    print('%5.1f  '%r[0][0]+'   '.join(t))
w,h=640,360;I=Image.new('RGB',(len(R[0])*w,h*len(pick)));D=ImageDraw.Draw(I)
for j,r in enumerate(pick):
    for k,x in enumerate(r): I.paste(Image.open(f'{d}/{x[2]}').resize((w,h),Image.LANCZOS),(k*w,j*h));D.text((k*w+6,j*h+4),f'{x[0]:.1f} s',fill=(255,255,0))
I.save(out,quality=88)
