import bpy, numpy as np
ref=bpy.data.images.load(r"C:\project-app\project-nado\design\mascot\sheet\side.jpg"); W,H=ref.size
A=np.array(ref.pixels[:],dtype=np.float32).reshape(H,W,4)[::-1,:,:3]  # top-down
r,g,b=A[...,0],A[...,1],A[...,2]
# eye: green pixels in head region
reg=A[250:700,600:1200]; gm=(reg[...,1]>reg[...,0]+0.08)&(reg[...,1]>reg[...,2]+0.05)
ys,xs=np.nonzero(gm); print("EYE row",ys.mean()+250,"col",xs.mean()+600,"n",len(ys))
lum=A.mean(2)
for row in range(380,720,8):
    nz=np.nonzero(lum[row,500:1100]<0.93)[0]
    print(row, nz[0]+500 if len(nz) else None)
