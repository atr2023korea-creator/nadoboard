import numpy as np, sys
from PIL import Image
O=r'C:/Users/pc/Documents/Codex/2026-12-03/new-chat/outputs/'
skin=np.array([0.996,0.784,0.725])
a=np.asarray(Image.open('bclean_front_v1.png').convert('RGB')).astype(np.float32)/255
o=np.asarray(Image.open(O+'나도리-민머리_front.jpg').convert('RGB')).astype(np.float32)/255
dist=np.load('bdist.npz')['front']
yy,xx=np.mgrid[0:a.shape[0],0:a.shape[1]]
lum=o.mean(2)
X0,X1,Y0,Y1=790,1132,285,572
box=(xx>X0)&(xx<X1)&(yy>Y0)&(yy<Y1)
sk=box&(lum>0.6)&(o[...,0]-o[...,1]<0.2)&(o[...,0]-o[...,2]<0.35)
med=np.median(o[sk],0)
fb=np.clip(o+(skin-med),0,1)
md=np.abs(fb-skin).max(2); t=np.clip((md-0.035)/0.07,0,1)[...,None]
fb=skin+(fb-skin)*t
d=np.minimum.reduce([xx-X0,X1-xx,yy-Y0,Y1-yy]).astype(np.float32)
w=np.clip(d/12,0,1)*np.clip((dist-12)/6,0,1)
w=(w*box)[...,None]
a=a*(1-w)+fb*w
for cx,cy,rx,ry in ((779,453,48,62),(1122,442,50,66)):
  e=((xx-cx)/rx)**2+((yy-cy)/ry)**2<1
  dark=lum<0.42; orange=(o[...,0]-o[...,1]>0.22)&~dark; light=(lum>0.86)&~dark
  pen=dark&(yy<405)&(xx<778)
  new=np.where(dark[...,None],o,np.where(orange[...,None],o,np.where(light[...,None],skin*0.6+0.4,skin)))
  m=e&~pen&(lum<0.97); bg=e&(lum>=0.97)
  a[e]=skin
Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save('bclean_front.png')
Image.fromarray((np.clip(a[250:720,700:1220],0,1)*255).astype(np.uint8)).save('ffix.png')
