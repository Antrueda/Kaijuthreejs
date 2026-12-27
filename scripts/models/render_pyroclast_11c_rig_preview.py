#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/previews/pyroclast_stage11c_rig_layout.png'
OUT.parent.mkdir(parents=True,exist_ok=True)
BONES=[
('Pyroclast_Root',None,(0,0,0),'root'),('Pelvis','Pyroclast_Root',(0,1,0),'body'),('Spine_Lower','Pelvis',(0,1.35,0),'body'),('Spine_Upper','Spine_Lower',(0,1.76,0),'body'),('Chest','Spine_Upper',(0,2.06,0),'body'),('Neck','Chest',(0,2.27,.02),'neck'),('Head','Neck',(0,2.42,.14),'head'),('Jaw','Head',(0,2.17,.45),'jaw'),
('Shoulder.L','Chest',(-.78,2,.02),'arm'),('UpperArm.L','Shoulder.L',(-.94,1.58,.08),'arm'),('Forearm.L','UpperArm.L',(-.98,1.15,.16),'arm'),('Hand.L','Forearm.L',(-.98,.91,.29),'hand'),('Finger1.L','Hand.L',(-1.14,.79,.40),'finger'),('Finger2.L','Hand.L',(-.98,.79,.43),'finger'),('Finger3.L','Hand.L',(-.82,.79,.40),'finger'),
('Hip.L','Pelvis',(-.46,.75,-.01),'leg'),('Knee.L','Hip.L',(-.46,.38,.05),'leg'),('Ankle.L','Knee.L',(-.46,.18,.34),'foot'),('Toe1.L','Ankle.L',(-.65,.16,.57),'toe'),('Toe2.L','Ankle.L',(-.46,.16,.57),'toe'),('Toe3.L','Ankle.L',(-.27,.16,.57),'toe'),
('Shoulder.R','Chest',(.78,2,.02),'arm'),('UpperArm.R','Shoulder.R',(.94,1.58,.08),'arm'),('Forearm.R','UpperArm.R',(.98,1.15,.16),'arm'),('Hand.R','Forearm.R',(.98,.91,.29),'hand'),('Finger1.R','Hand.R',(.82,.79,.40),'finger'),('Finger2.R','Hand.R',(.98,.79,.43),'finger'),('Finger3.R','Hand.R',(1.14,.79,.40),'finger'),
('Hip.R','Pelvis',(.46,.75,-.01),'leg'),('Knee.R','Hip.R',(.46,.38,.05),'leg'),('Ankle.R','Knee.R',(.46,.18,.34),'foot'),('Toe1.R','Ankle.R',(.27,.16,.57),'toe'),('Toe2.R','Ankle.R',(.46,.16,.57),'toe'),('Toe3.R','Ankle.R',(.65,.16,.57),'toe'),
('Tail_Base','Pelvis',(0,1.03,-.46),'tail'),('Tail_01','Tail_Base',(0,1.01,-.74),'tail'),('Tail_02','Tail_01',(0,.93,-1.16),'tail'),('Tail_03','Tail_02',(.02,.85,-1.52),'tail'),('Tail_04','Tail_03',(.04,.78,-1.88),'tail'),('Tail_Tip','Tail_04',(.04,.75,-2.06),'tail')]
by={b[0]:b for b in BONES}
colors={'root':'#94a3b8','body':'#f97316','neck':'#fb923c','head':'#facc15','jaw':'#fef08a','arm':'#38bdf8','hand':'#0ea5e9','finger':'#7dd3fc','leg':'#a78bfa','foot':'#8b5cf6','toe':'#c4b5fd','tail':'#34d399','tail_tip':'#10b981'}
W,H=1720,1160
im=Image.new('RGB',(W,H),'#0b1220');d=ImageDraw.Draw(im)
font_path='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; bold_path='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font=ImageFont.truetype(font_path,16); small=ImageFont.truetype(font_path,12); title=ImageFont.truetype(bold_path,34); subtitle=ImageFont.truetype(bold_path,22)
d.text((60,35),'PYROCLAST · STAGE 11C ARMATURE',font=title,fill='#f8fafc')
d.text((60,82),'40 semantic joints · 166 skinned parts · two-joint torso blend',font=font,fill='#94a3b8')
# panels
panels=[(50,140,810,1030,'FRONT VIEW'),(870,140,1670,1030,'SIDE VIEW')]
for x0,y0,x1,y1,label in panels:
 d.rounded_rectangle((x0,y0,x1,y1),radius=24,fill='#111c2e',outline='#263449',width=2)
 d.text((x0+28,y0+22),label,font=subtitle,fill='#e2e8f0')
# coordinate transforms
def pt_front(pos,panel):
 x0,y0,x1,y1,_=panel; scale=260
 return (int((x0+x1)/2+pos[0]*scale),int(y1-90-pos[1]*scale))
def pt_side(pos,panel):
 x0,y0,x1,y1,_=panel; scale=250
 return (int((x0+x1)/2+pos[2]*scale),int(y1-90-pos[1]*scale))
for panel,project in [(panels[0],pt_front),(panels[1],pt_side)]:
 for name,parent,pos,role in BONES:
  if panel is panels[0] and role in ('tail','tail_tip'):
   continue  # tail is posterior; show it in the side view instead of overlapping the front projection
  if parent and not (panel is panels[0] and by[parent][3] in ('tail','tail_tip')):
   p0=project(by[parent][2],panel);p1=project(pos,panel)
   d.line((p0,p1),fill=colors[role],width=5)
 for name,parent,pos,role in BONES:
  if panel is panels[0] and role in ('tail','tail_tip'):
   continue
  x,y=project(pos,panel);r=8 if role not in ('finger','toe') else 5
  d.ellipse((x-r,y-r,x+r,y+r),fill=colors[role],outline='#e2e8f0',width=2)
  if role in ('root','body','head','jaw','arm','hand','leg','tail','tail_tip'):
   dx=10 if pos[0]>=0 else -120
   d.text((x+dx,y-20),name,font=small,fill='#e2e8f0')
# footer legend
x=75;y=1080
d.text((x,y),'JOINT GROUPS',font=small,fill='#94a3b8');x+=130
for role,label in [('body','Spine/body'),('head','Head/jaw'),('arm','Arms/hands'),('leg','Legs/feet'),('tail','Tail')]:
 d.ellipse((x,y+2,x+13,y+15),fill=colors[role]);d.text((x+20,y),label,font=small,fill='#cbd5e1');x+=150
im.save(OUT,optimize=True)
print(OUT)
