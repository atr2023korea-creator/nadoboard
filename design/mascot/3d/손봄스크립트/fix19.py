# 툰18 → 툰19: 렌더 화면에서 고를 칸을 정하고, UV 렌더로 질감 칸을 찾아 고친다
import bpy, numpy as np
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
img=bpy.data.images['나도리 · 눈과 입선.001']; W,H=img.size
T=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
POS=np.load(D+r"\t18_pos.npy")
def load(p):
    i=bpy.data.images.load(p); a=np.array(i.pixels[:],dtype=np.float32).reshape(i.size[1],i.size[0],4); bpy.data.images.remove(i); return a[::-1]  # 위→아래 순서
s=lambda a: np.clip(a,0,1)**(1/2.2)
def texidx(uvr):
    u=uvr[...,0]; v=uvr[...,1]; ok=(u>0)|(v>0)
    return ok,(np.clip(v*H,0,H-1)).astype(int),(np.clip(u*W,0,W-1)).astype(int)
def box(sh,x0,y0,x1,y1):
    m=np.zeros(sh,bool); m[y0:y1,x0:x1]=True; return m
SHIRT=np.median(T[(s(T[...,:3]).min(-1)>0.86)][:,:3],axis=0)
stat={}
def paint(name,sel_fn,col,dil=0,xr=None):
    uvr=load(D+rf"\r_{name}_uv.exr"); ok,ty,tx=texidx(uvr)
    S_=s(T[ty,tx,:3]); Z=POS[ty,tx,2]
    m=sel_fn(S_,Z,uvr.shape[:2])&ok
    P3=POS[ty,tx]; good=np.isfinite(P3[...,0])
    for ax in (0,1):
        for sh_ in (-2,2):
            d=np.linalg.norm(P3-np.roll(P3,sh_,ax),axis=-1); good&=~(d>0.004)
    hairish=(np.abs(S_-np.array([0.70,0.43,0.35])**(1/2.2)).max(-1)<0.10)&(Z>1.255)
    m&=good
    if xr: m&=(np.abs(P3[...,0])>xr[0])&(np.abs(P3[...,0])<xr[1])
    if not callable(col) and np.abs(np.asarray(col)-SHIRT).max()<1e-6: m&=~hairish
    yy,xx=ty[m],tx[m]; n=0
    for dy in range(-dil,dil+1):
        for dx in range(-dil,dil+1):
            Y=np.clip(yy+dy,0,H-1); X=np.clip(xx+dx,0,W-1)
            c=col(Y,X) if callable(col) else col
            T[Y,X,:3]=c; n+=len(Y)
    stat[name+str(len(stat))]=int(m.sum())
# A) 가슴: 흰 셔츠 위 살구·갈색 번짐 → 셔츠 흰색
uvc=load(D+r"\r_chest_uv.exr"); okc,cy,cx=texidx(uvc); ZV=POS[cy[430,512],cx[430,512],2]
SKIN=np.array([1.0,0.92,0.89])
def chest(S_,Z,sh):
    navy=S_[...,2]>S_[...,0]+0.04
    red=(S_[...,0]>S_[...,1]+0.22)&(S_[...,0]>S_[...,2]+0.18)&(S_[...,0]<0.995)
    white=(S_.min(-1)>0.85)&((S_.max(-1)-S_.min(-1))<0.06)
    skin_keep=(np.abs(S_-SKIN).max(-1)<0.14)&(Z>ZV)
    return box(sh,0,380,1024,1024)&~navy&~red&~white&~skin_keep&(Z<ZV+0.004)
paint('chest',chest,SHIRT)
# 아랫단 쪽도 같은 규칙(스카프 옆 점들이 위쪽에 이어짐)
def chest2(S_,Z,sh):
    navy=S_[...,2]>S_[...,0]+0.04
    red=(S_[...,0]>S_[...,1]+0.22)&(S_[...,0]>S_[...,2]+0.18)&(S_[...,0]<0.995)
    white=(S_.min(-1)>0.85)&((S_.max(-1)-S_.min(-1))<0.06)
    sk=np.abs(S_-SKIN).max(-1)<0.06
    return box(sh,290,0,740,520)&~navy&~red&~white&~sk
paint('hem',chest2,SHIRT)
# B) 셔츠 아랫단의 남색 점 → 셔츠 흰색
def hem(S_,Z,sh): return box(sh,280,440,750,522)&(S_[...,2]>S_[...,0]+0.04)&(Z>0.95)
paint('hem',hem,SHIRT)
# C) 옆얼굴: 귀의 갈색 무늬, 볼의 갈색 획 → 피부
HAIRC=None
def brown(S_): return (S_[...,0]>S_[...,2]+0.16)&(S_.min(-1)<0.72)
skin_lin=np.array([1.0,0.92,0.89])**2.2
_u=load(D+"/r_side_uv.exr"); _o,_y,_x=texidx(_u); _S=s(T[_y,_x,:3])[400:640,480:660]; _k=(np.abs(_S-SKIN).max(-1)<0.09)&~brown(_S)
EARC=np.median(T[_y,_x,:3][400:640,480:660][_k],axis=0); print("EARC",EARC)
paint('side',lambda S_,Z,sh: box(sh,495,415,640,625)&brown(S_), EARC, xr=(0.055,0.084))
paint('side',lambda S_,Z,sh: (box(sh,265,495,320,545)|box(sh,325,580,355,615))&brown(S_)&(Z<1.395), np.array([1.0,0.92,0.89])**2.2)
# D) 머리카락 흰 점·검은 막대 → 머리색
hm=(np.abs(s(T[...,:3])-np.array([0.70,0.43,0.35])**(1/2.2)).max(-1)<0.12)
HAIRC=np.median(T[hm][:,:3],axis=0)
def hairfix(name,extra=None):
    col=load(D+rf"\r_{name}_col.png")[...,:3]
    # 화면의 머리 칸 → 넓혀서(닫기) 그 안의 흰 점만
    hcol=np.abs(col-np.array([0.70,0.43,0.35])**(1/2.2)).max(-1)<0.16
    k=6; dil=np.zeros_like(hcol)
    for dy in range(-k,k+1):
        for dx in range(-k,k+1): dil|=np.roll(np.roll(hcol,dy,0),dx,1)
    ero=np.ones_like(dil)
    for dy in range(-k,k+1):
        for dx in range(-k,k+1): ero&=np.roll(np.roll(dil,dy,0),dx,1)
    def f(S_,Z,sh):
        wh=(S_.min(-1)>0.78)&((S_.max(-1)-S_.min(-1))<0.10)
        m=ero&~hcol&wh&(Z>1.36)
        if extra is not None: m|=extra(S_,Z,sh)
        return m
    paint(name,f,HAIRC,dil=0)
hairfix('side',lambda S_,Z,sh: box(sh,300,15,355,315)&(S_.max(-1)<0.30))
hairfix('face')
print("STAT",stat,"ZV",round(float(ZV),4))
img.pixels[:]=T.ravel(); img.pack()
bpy.ops.wm.save_as_mainfile(filepath=D+r"\툰19.blend",copy=True)
print("DONE")
import sys; sys.stdout.flush()
