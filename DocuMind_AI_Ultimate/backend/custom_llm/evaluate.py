"""Evaluate strict exact-match on a held-out synthetic data seed."""
import argparse
import json
from pathlib import Path
import time
from .dataset import synthetic
from .inference import load_model,validate
from .tokenizer import TOKENIZER as T

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--checkpoint",default="models/documind_tiny.pt")
    parser.add_argument("--count",type=int,default=100)
    parser.add_argument("--seed",type=int,default=91842)
    parser.add_argument("--output",default="models/evaluation.json")
    args=parser.parse_args()
    path=Path(args.checkpoint).resolve()
    model=load_model(str(path),path.stat().st_mtime_ns)
    cases=[]
    started=time.perf_counter()
    for e in synthetic(args.seed,args.count):
        prompt=T.prompt(e["question"],e["passages"],model.cfg.context-64)
        generated=T.decode(model.generate(prompt,64)).strip()
        cases.append({"question":e["question"],"expected":e["answer"],"generated":generated,
            "correct":generated==e["answer"],"exact_source_match":validate(generated,e["passages"]) is not None})
    report={"count":len(cases),"exact_correct":sum(c["correct"] for c in cases),
            "exact_source_matches":sum(c["exact_source_match"] for c in cases),
            "seconds":round(time.perf_counter()-started,3),"seed":args.seed,"cases":cases,
            "note":"Synthetic held-out seed, not a benchmark of arbitrary real documents. Source match does not imply correctness."}
    Path(args.output).write_text(json.dumps(report,indent=2),encoding="utf-8")
    print({k:v for k,v in report.items() if k!="cases"})
if __name__=="__main__":main()
