# Listens to every recording (Gemini, audio in): are the words right, is it natural, is the accent believable? python3 scripts/check-voices.py [filter]
import base64,glob,json,os,re,subprocess,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); d=root+'/web/public/audio/voice/'
want=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {LINES,SHOUTS,OWNER,ASKS,askClip} from './sim/riders.js';import {GREET,MEMORY} from './sim/haggle.js';const o={};
for(const w in LINES)for(const m in LINES[w])LINES[w][m].forEach((t,i)=>o[`ride/${w}-${m}-${i}`]=t);
for(const w in ASKS)for(const k in ASKS[w])o[askClip(w,k)]=ASKS[w][k];
for(const w in SHOUTS)SHOUTS[w].forEach((t,i)=>o[`ride/${w}-${i}`]=t);
for(const k in OWNER)[].concat(OWNER[k]).forEach((t,i)=>o[`ride/owner-${k}${Array.isArray(OWNER[k])?'-'+i:''}`]=t);
for(const w in GREET){o[`greet/${w}`]=GREET[w];for(const m in MEMORY)o[`greet/${w}-${m}`]=MEMORY[m][w]}console.log(JSON.stringify(o))"""],cwd=root))
f=sys.argv[1] if len(sys.argv)>1 else ''
files=[k for k in want if f in k]; miss=[k for k in files if not os.path.exists(d+k+'.mp3')]; files=[k for k in files if k not in miss]
def ask(b):
  parts=[{"text":"Audio lines for a comic video game set in Zimbabwe. Be strict. For each clip write exactly what you hear, and score natural (0-10: a real person speaking, not text-to-speech) and accent (0-10: believable Zimbabwean or southern African English)."}]
  for i,k in enumerate(b): parts+=[{"text":f"Clip {i}:"},{"inlineData":{"mimeType":"audio/mp3","data":base64.b64encode(open(d+k+'.mp3','rb').read()).decode()}}]
  parts.append({"text":'JSON list only: [{"clip":0,"heard":"...","natural":0,"accent":0}]'})
  r=urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",json.dumps({"contents":[{"parts":parts}],"generationConfig":{"responseMimeType":"application/json"}}).encode(),{"content-type":"application/json","x-goog-api-key":os.environ["GEMINI_API_KEY"]})
  for n in range(3):
    try: return [(b[x['clip']],x) for x in json.loads(json.load(urllib.request.urlopen(r,timeout=100))["candidates"][0]["content"]["parts"][-1]["text"])]
    except Exception as e: err=e
  print('batch failed',err); return []
w=lambda s:re.sub(r'[^a-z ]','',s.lower()).split()
with ThreadPoolExecutor(8) as p: res=[x for r in p.map(ask,[files[i:i+9] for i in range(0,len(files),9)]) for x in r]
import collections; by=collections.defaultdict(list); bad=[]
for k,x in res:
  who=re.split(r'[/-]',k)[1]; by[who].append(x); a,b=set(w(want[k])),set(w(x['heard'])); m=len(a-b)/max(1,len(a))
  if m>.25 or x['natural']<6 or x['accent']<5: bad.append((k,x['natural'],x['accent'],want[k],x['heard']))
print(len(res),'heard, missing files',miss)
for k,v in by.items(): print(k,'natural',round(sum(x['natural'] for x in v)/len(v),1),'accent',round(sum(x['accent'] for x in v)/len(v),1))
for b in bad: print('LOOK',*b,sep=' | ')
