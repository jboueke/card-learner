"""Claude artifact preview: same app, with pictures for a sample of cards packed into JSON. Usage: preview.py <site> <out>"""
import json,sys,os,base64,urllib.request,shutil,glob
from concurrent.futures import ThreadPoolExecutor
S,O=sys.argv[1:3];V=json.load(open(f"{S}/data/version.json"));d=f"{S}/data/{V['v']}";D=json.load(open(d+"/cards.json"));C=[dict(zip(D["fields"],c)) for c in D["cards"]]
ids=[]
def add(s,b=0):
    if (s,b) not in ids: ids.append((s,b))
for c in [c for c in C if not c["fl"]&1 and not c["f"][0][2].startswith("Basic")][:380]+[c for c in C if c["gc"]]:
    add(c["i"]); c["bk"] and add(c["i"],1)
Y={s:r for f in glob.glob(d+"/y*.json") for s,r in json.load(open(f)).items()}
for s in("TRK","NAU","MDD"):
    for r in Y[s]: add(r[3])
def img(x):
    p=f"cache/img-{x[0]}{x[1]}"
    if not os.path.exists(p): open(p,"wb").write(urllib.request.urlopen(urllib.request.Request(f"https://cards.scryfall.io/grid/{'back' if x[1] else 'front'}/{x[0][0]}/{x[0][1]}/{x[0]}.webp",headers={"User-Agent":"mtg-card-learner/1.0"}),timeout=40).read())
    return base64.b64encode(open(p,"rb").read()).decode()
with ThreadPoolExecutor(8) as ex: B=list(ex.map(img,ids))
shutil.rmtree(O,ignore_errors=True);os.makedirs(O+"/packs");n=24
for i in range(0,len(B),n): json.dump(B[i:i+n],open(f"{O}/packs/p{i//n}.json","w"))
open(O+"/preview.js","w").write("window.MTGL_PREVIEW="+json.dumps({s+("b" if b else ""):f"{i//n}:{i%n}" for i,(s,b) in enumerate(ids)})+"\n")
shutil.copytree(d,O+"/data/x");V["v"]="x";json.dump(V,open(O+"/data/version.json","w"))
for f in("app.js","style.css"): shutil.copy(f"{S}/{f}",O)
shutil.copytree(f"{S}/fonts",O+"/fonts")
h=open(f"{S}/index.html").read().replace('<script src="app.js">','<script src="preview.js"></script><script src="app.js">').replace('<title>Card learner</title>','<title>Card learner</title>\n<meta name="claude:search" content="App for learning Magic: The Gathering cards. Pick a category, set or format, browse cards as thumbnails, then step through large cards with rules text, printings, prices, combos and decks. Tracks seen cards and favorites. Wine-red playmat look. Also: MTG flashcards, card trainer.">')
import re
h=re.sub(r'<meta http-equiv="Content-Security[^>]*>\n',"",h);h=re.sub(r'<link rel="(manifest|icon|apple-touch-icon)"[^>]*>','',h).replace(",viewport-fit=cover","")
open(O+"/index.html","w").write(h);print(len(ids),"pictures")
