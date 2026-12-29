from PIL import Image,ImageEnhance
import glob,os,sys
src='fin';dst='../public/people';os.makedirs(dst,exist_ok=True)
def vivid(a,k):
    r=ImageEnhance.Color(a).enhance(k);r.putalpha(a.getchannel('A'));return r
for w in ('gym','women','senior','youth'):
    fs=[f'{src}/{w}_{i}.png' for i in range(9)]
    if not all(map(os.path.exists,fs)):print(w,'waiting');fs=[f if os.path.exists(f) else f'{src}/{w}_0.png' for f in fs]
    o=Image.new('RGBA',(9*560,560))
    for i,f in enumerate(fs):o.paste(vivid(Image.open(f),1.18).resize((560,560),Image.LANCZOS),(i*560,0))
    o.save(f'{dst}/{w}.webp',quality=82,method=5)
for f in glob.glob(src+'/f_*.png'):vivid(Image.open(f),1.25).resize((160,160),Image.LANCZOS).save(f'{dst}/{os.path.basename(f)[:-4]}.webp',quality=86,method=6)
for f in sorted(os.listdir(dst)):print(f,os.path.getsize(dst+'/'+f)>>10,end='K ')
