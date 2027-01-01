"""App icon: three fanned cards on the playmat red. Needs Pillow; the result is committed, so the build does not run this."""
from PIL import Image,ImageDraw
import sys
S=1024; im=Image.new("RGB",(S,S),"#641430")
for ang,col in((18,"#c9566f"),(0,"#f6dfe5"),(-18,"#ffffff")):
    l=Image.new("RGBA",(S,S)); d=ImageDraw.Draw(l); d.rounded_rectangle((322,215,702,745),38,fill=col,outline="#3a0a1b",width=14)
    if ang==-18: d.polygon([(512,330),(610,480),(512,630),(414,480)],fill="#8a1a41")
    l=l.rotate(ang,center=(512,980),resample=Image.BICUBIC); im.paste(l,(0,0),l)
for n in(180,192,512): im.resize((n,n),Image.LANCZOS).save(f"{sys.argv[1]}/icon-{n}.png")
