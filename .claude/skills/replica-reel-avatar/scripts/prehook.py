"""prehook.py out.mp4 bg_clip.mp4 h1.mp4 [a0 b0] h2.mp4 [a1 b1]
Composite: background avatar clip (muted, looped/stretched) full-frame 1080x1920 + husband clips concatenated
in a rounded inset bottom-left. Audio = husband only. Raw speed (montage applies 1.15 later)."""
import sys,subprocess,json
out,bg=sys.argv[1],sys.argv[2]
hs=[]
a=sys.argv[3:]
i=0
while i<len(a):
    hs.append((a[i],float(a[i+1]),float(a[i+2]))); i+=3
dur=sum(b-x for _,x,b in hs)
W,H=1080,1920; IW=470; IH=int(IW*16/9)//2*2; X=24; Y=H-IH-70
inputs=['-i',bg]
fc=[]
for k,(f,x,b) in enumerate(hs):
    inputs+=['-ss',str(x),'-t',str(b-x),'-i',f]
    fc.append(f'[{k+1}:v]scale={IW}:{IH}:force_original_aspect_ratio=increase,crop={IW}:{IH},fps=30,setsar=1[hv{k}];[{k+1}:a]aresample=48000[ha{k}]')
cat=''.join(f'[hv{k}][ha{k}]' for k in range(len(hs)))
fc.append(f'{cat}concat=n={len(hs)}:v=1:a=1[hv][ha]')
R=36
fc.append(f"[hv]format=yuva420p,geq=lum='p(X,Y)':a='if(gt(abs(W/2-X),W/2-{R})*gt(abs(H/2-Y),H/2-{R}),if(lte(hypot({R}-(W/2-abs(W/2-X)),{R}-(H/2-abs(H/2-Y))),{R}),255,0),255)':cb='p(X,Y)':cr='p(X,Y)'[hr]")
fc.append(f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=30,setsar=1,loop=loop=-1:size=1000,trim=duration={dur:.3f},setpts=PTS-STARTPTS[bgv]")
fc.append(f"[bgv][hr]overlay={X}:{Y}:shortest=1,format=yuv420p[v]")
cmd=['ffmpeg','-v','error','-y']+inputs+['-filter_complex',';'.join(fc),'-map','[v]','-map','[ha]','-c:v','libx264','-crf','16','-preset','veryfast','-c:a','aac','-b:a','192k','-t',f'{dur:.3f}',out]
subprocess.run(cmd,check=True)
print('ok',out,round(dur,2))
