import sys
from PIL import Image
P=sys.argv[1]; ks=['stand','walk','run','armscross','handhip','wave','sit','crouch','lookback','tilt']
W=Image.new('RGB',(3000,1800),'white')
for i,k in enumerate(ks):
    im=Image.open(f'{P}_pose_{k}.png').convert('RGBA'); W.paste(im,((i%5)*600,(i//5)*900),im)
W.save(f'{P}_poses.png')
