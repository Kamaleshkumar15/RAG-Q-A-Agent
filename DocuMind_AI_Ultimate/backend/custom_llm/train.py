"""Train from random initial weights using AdamW and causal next-token loss."""
import argparse
from dataclasses import asdict
import json
from pathlib import Path
import random
import time
import torch
from torch.nn import functional as F
from .model import TinyGPT,ModelConfig
from .dataset import synthetic,custom_examples,qa_tokens,language_windows
from .tokenizer import TOKENIZER as T

def batch(examples,rng,n,device):
    chosen=rng.choices(examples,k=n)
    length=max(len(x) for x,y in chosen)
    xs=[x+[T.PAD]*(length-len(x)) for x,y in chosen]
    ys=[y+[-100]*(length-len(y)) for x,y in chosen]
    return torch.tensor(xs,device=device),torch.tensor(ys,device=device)

@torch.no_grad()
def evaluate(model,data,rng,device,n=8):
    model.eval()
    losses=[]
    for _ in range(4):
        x,y=batch(data,rng,n,device)
        logits,_=model(x)
        losses.append(float(F.cross_entropy(logits.view(-1,model.cfg.vocab_size),y.view(-1))))
    model.train()
    return sum(losses)/len(losses)

def train(args):
    torch.manual_seed(args.seed)
    rng=random.Random(args.seed)
    torch.set_num_threads(args.threads)
    device="cuda" if args.device=="auto" and torch.cuda.is_available() else ("cpu" if args.device=="auto" else args.device)
    cfg=ModelConfig(context=512,width=64,layers=2,heads=4,dropout=0.0) if args.preset=="tiny" else ModelConfig()
    model=TinyGPT(cfg).to(device)
    prior_steps=prior_pretrain=0
    if args.resume:
        # Resume weights only, not optimizer state.
        ck=torch.load(args.resume,map_location="cpu",weights_only=True)
        prior_steps=ck.get("metadata",{}).get("qa_steps",0)
        prior_pretrain=ck.get("metadata",{}).get("pretrain_steps",0)
        cfg=ModelConfig(**ck["config"])
        model=TinyGPT(cfg).to(device);model.load_state_dict(ck["state"])
    optimizer=torch.optim.AdamW(model.parameters(),lr=args.lr,weight_decay=0.01)
    qa_train=[qa_tokens(e,cfg.context) for e in synthetic(args.seed,args.examples)]
    qa_train.extend(qa_tokens(e,cfg.context) for e in custom_examples(args.qa_jsonl))
    validation=[qa_tokens(e,cfg.context) for e in synthetic(args.seed+10000,256)]
    pre=list(language_windows(args.pretrain_dir,cfg.context))
    if args.pretrain_steps and not pre:raise ValueError("Provide TXT files via --pretrain-dir for pretraining")
    start=time.perf_counter();metrics=[]
    print(f"device={device} parameters={model.count_parameters():,} config={cfg}",flush=True)
    for label,steps,data in [("pretrain",args.pretrain_steps,pre),("qa",args.steps,qa_train)]:
        for i in range(1,steps+1):
            x,y=batch(data,rng,args.batch,device)
            optimizer.zero_grad(set_to_none=True)
            logits,_=model(x)
            loss=F.cross_entropy(logits.reshape(-1,cfg.vocab_size),y.reshape(-1))
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.0)
            optimizer.step()
            if i==1 or i%args.log_every==0 or i==steps:
                val=evaluate(model,validation,rng,device) if label=="qa" else None
                row={"phase":label,"step":i,"loss":round(float(loss.detach()),5),"validation_loss":None if val is None else round(val,5)}
                metrics.append(row)
                print(row,flush=True)
    path=Path(args.output);path.parent.mkdir(parents=True,exist_ok=True)
    meta={"config":asdict(cfg),"parameters":model.count_parameters(),"qa_steps":args.steps+prior_steps,"pretrain_steps":args.pretrain_steps+prior_pretrain,"session_qa_steps":args.steps,"examples":len(qa_train),"seed":args.seed,"seconds":round(time.perf_counter()-start,2),"metrics":metrics,"note":"Synthetic QA training; not a general-purpose pretrained LLM."}
    torch.save({"config":asdict(cfg),"state":{k:v.detach().cpu() for k,v in model.state_dict().items()},"metadata":meta},path)
    path.with_suffix(".json").write_text(json.dumps(meta,indent=2),encoding="utf-8")
    print("Saved:",path,flush=True)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--preset",choices=["tiny","standard"],default="tiny");p.add_argument("--steps",type=int,default=1000)
    p.add_argument("--examples",type=int,default=4000);p.add_argument("--batch",type=int,default=8)
    p.add_argument("--lr",type=float,default=0.001);p.add_argument("--seed",type=int,default=17)
    p.add_argument("--threads",type=int,default=4);p.add_argument("--device",choices=["auto","cpu","cuda"],default="auto")
    p.add_argument("--pretrain-dir");p.add_argument("--pretrain-steps",type=int,default=0);p.add_argument("--qa-jsonl")
    p.add_argument("--resume");p.add_argument("--output",default="models/documind_tiny.pt");p.add_argument("--log-every",type=int,default=100)
    args=p.parse_args()
    if min(args.steps,args.batch,args.examples,args.threads,args.log_every)<1: p.error("Training arguments must be positive.")
    train(args)
if __name__=="__main__":main()
