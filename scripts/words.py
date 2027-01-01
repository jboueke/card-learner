"""Read content/keywords.md and content/slang.md, add keywords from the card data, and link everything to cards.

Problems in the two files (a card or word that does not exist, a missing answer) are printed as "words: ..." and never stop the daily update."""
import re,collections
REG=lambda c:not c["fl"]&1
# variants of an explained keyword, and words that work only on Magic Arena
SKIP=re.compile(r"(?!land|basic land).*(cycling|walk)$|(legendary|nonbasic) landwalk$|typecycling|landcycling|specialize|double team|intensity|double|triple|convert|hexproof from|commander ninjutsu|double agenda")
slug=lambda s:re.sub(r"[^a-z0-9]+","-",s.lower()).strip("-")
# texts link to a word wherever one of its forms stands: its name, its plural and what content/ adds
def forms(n): n=n.lower(); return [n] if n.endswith("s") else [n,n+"s"]
phrases=lambda x:[y.strip().lower() for y in x.split(", ") if y.strip()]
def read(path):
    out=[]
    for n,l in enumerate(open(path,encoding="utf-8"),1):
        l=l.rstrip("\n"); m=re.match(r"([#=\-?!&~@\"*+]) (\S.*)",l)
        if not m: continue
        t,x=m[1],m[2].strip()
        if t=="#" :
            if " | " not in x: continue
            a,g=x.split(" | "); out.append(dict(n=a,g=g,m="",r=[],q=[],rel=[],ex=[],also=[],say="",l=forms(a)))
        elif not out: continue
        elif t=="=": out[-1]["m"]=x
        elif t=="-": out[-1]["r"].append(x)
        elif t=="?": out[-1]["q"].append([x,""])
        elif t=="!": out[-1]["q"][-1][1]=x
        elif t=="&": out[-1]["rel"]=[y.strip() for y in x.split(", ")]
        elif t=="~": out[-1]["ex"]=[y.strip() for y in x.split(";")]
        elif t=="@": out[-1]["also"]=[y.strip() for y in x.split(", ")]
        elif t=="+": out[-1]["l"]+=phrases(x)
        elif t=="*": out[-1]["l"]=[] if x=="-" else phrases(x)
        elif t=='"': out[-1]["say"]=x
    return out
def build(folder,official,cards,names):
    K=read(f"{folder}/keywords.md"); S=read(f"{folder}/slang.md"); bad=[]
    # official reminder text: the words in brackets behind a keyword at the start of a line, taken from the most cards
    by=collections.defaultdict(list)
    for i,c in enumerate(cards):
        for k in c["ks"]: by[k.lower()].append(i)
    def reminder(k):
        p=re.compile(r"^"+re.escape(k)+r"(?! strike)\b[^()\n.]*\(([^)]*)\)",re.I|re.M); n=collections.Counter()
        for i in by.get(k.lower(),[]):
            for f in cards[i]["f"]:
                m=p.search(f[3])
                if m: n[m[1]]+=1
        return n.most_common(1)[0][0] if n else ""
    have={w["n"].lower() for w in K}
    for k in sorted(official["keywordAbilities"]):
        if k.lower() in have or SKIP.fullmatch(k.lower()): continue
        t=reminder(k)
        if t: K.append(dict(n=k,g="More keywords",m="",r=[],q=[],rel=[],ex=[],also=[],say="",l=[],o=t))
    groups=list(dict.fromkeys(w["g"] for w in K)); K.sort(key=lambda w:(groups.index(w["g"]),w["n"].lower()))
    for w in K: w.setdefault("o",reminder(w["n"]))
    sg=list(dict.fromkeys(w["g"] for w in S)); S.sort(key=lambda w:sg.index(w["g"]))
    for w in K: w["id"]="k-"+slug(w["n"])
    for w in S: w["id"]="s-"+slug(w["n"])
    ids={}
    for w in S+K: ids[w["n"].lower()]=w["id"]
    own={t:{w["n"].lower():w["id"] for w in L} for t,L in(("k",K),("s",S))}
    if len({w["id"] for w in K+S})!=len(K+S): bad.append("a word is there twice")
    links={}
    def card(n,w):
        c=names.get(n)
        if not c: bad.append(f"{w['n']}: no card {n}"); return None
        links[n]=c["k"]; return c["k"]
    used={x for w in K for x in w["l"]}
    for w in S: w["l"]=[x for x in w["l"] if x not in used]  # a keyword wins over slang with the same name
    for w in K+S: w["l"]=[] if w["g"]=="More keywords" else list(dict.fromkeys(w["l"]))  # short entries: only on cards that have them
    lists={}
    for c in cards: c["w"]=[]
    for t,L in(("k",K),("s",S)):
        for w in L:
            rel=[own[t].get(x.lower()) or ids.get(x.lower()) or bad.append(f"{w['n']}: no word {x}") for x in w["rel"]]; w["rel"]=[x for x in rel if x and x!=w["id"]]
            for x in re.findall(r"\[\[(.+?)\]\]"," ".join([w["m"],w["say"],*w["r"],*sum(w["q"],[])])): card(x,w)
            for q in w["q"]:
                if not q[1]: bad.append(w["n"]+": a situation has no answer")
            if not w["m"] and not w.get("o") or not w["g"] or t=="s" and not(w["say"] and w["r"]): bad.append(w["n"]+": incomplete")
            w["ex"]=[k for k in(card(x,w) for x in w["ex"]) if k]
            if t=="k":
                m=[i for i in by.get(w["n"].lower(),[]) if REG(cards[i])]
                for i in by.get(w["n"].lower(),[]): cards[i]["w"].append(w["id"])
                if m:
                    lists[w["id"]]=m; w["c"]=len(m)
                    w["ex"]=w["ex"] or [cards[i]["k"] for i in m if not cards[i]["f"][0][2].startswith("Basic")][:8]
    for x in bad: print("words:",x)
    return {"k":[{a:b for a,b in w.items() if b} for w in K],"s":[{a:b for a,b in w.items() if b} for w in S],"cards":links},lists
