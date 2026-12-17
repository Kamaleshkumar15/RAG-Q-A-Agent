"""Local inference with bounded, exact-source validation and a transparent extract fallback."""
import os
import re
from pathlib import Path
from functools import lru_cache
from threading import RLock
from .tokenizer import TOKENIZER as T

ROOT=Path(__file__).resolve().parents[1]
LOCK=RLock()

def checkpoint_path():
    path=Path(os.getenv("CUSTOM_LLM_PATH","models/documind_tiny.pt"))
    return path if path.is_absolute() else ROOT/path

def readiness():
    import importlib.util
    return {"checkpoint_exists":checkpoint_path().is_file(),"torch_installed":importlib.util.find_spec("torch") is not None}

@lru_cache(maxsize=1)
def load_model(path,mtime_ns):
    import torch
    from .model import TinyGPT,ModelConfig
    torch.set_num_threads(max(1,int(os.getenv("CUSTOM_LLM_THREADS","4"))))
    checkpoint=torch.load(path,map_location="cpu",weights_only=True)
    cfg=ModelConfig(**checkpoint["config"])
    if cfg.vocab_size!=T.vocab_size:raise ValueError("Checkpoint tokenizer vocabulary mismatch")
    model=TinyGPT(cfg)
    model.load_state_dict(checkpoint["state"])
    model.eval()
    return model

def source_window(text,question,limit=360):
    """Select a compact nearby sentence window using query word overlap."""
    if len(text)<=limit:return text
    terms=set(re.findall(r"\w+",question.lower()))-{"what","is","the","a","of","in","how","many","does","do","are","and","to","for"}
    matches=list(re.finditer(r"[^.!?\n]+[.!?]?",text))
    best=max(matches,key=lambda m:len(terms & set(re.findall(r"\w+",m.group().lower()))),default=None)
    start=max(0,(best.start() if best else 0)-30)
    return text[start:start+limit]

def validate(answer,passages):
    label,sep,value=answer.partition("|")
    if not sep or not value.strip() or len(value)>150:return None
    value=value.strip()
    if not any(c.isalnum() for c in value):return None
    # Exact contiguous match; no semantic truth guarantee.
    for p in passages:
        pattern=(r"(?<!\w)" if value[0].isalnum() else "")+re.escape(value)+(r"(?!\w)" if value[-1].isalnum() else "")
        if p["label"]==label.strip() and re.search(pattern,p["excerpt"]):
            return value,p
    return None

def answer_custom(question,passages):
    path=checkpoint_path()
    if not path.exists():raise RuntimeError("Train the custom model first or restore the bundled starter checkpoint.")
    with LOCK:
        model=load_model(str(path),path.stat().st_mtime_ns)
        max_new=min(64,model.cfg.context//4)
        # Build compact passages and keep the prompt within the model's own context budget.
        available=max(80,model.cfg.context-max_new-min(240,len(T.encode(question)))-48)
        per=max(32,min(360,available//max(1,len(passages))))
        compact=[{**s,"excerpt":source_window(s["excerpt"],question,per)} for s in passages]
        prompt=T.prompt(question,compact,model.cfg.context-max_new)
        generated=T.decode(model.generate(prompt,max_new_tokens=max_new)).strip()
    matched=validate(generated,compact)
    if matched:
        value,source=matched
        return f"{value} [{source['label']}]",[next(s for s in passages if s["label"]==source["label"])],"exact_match"
    # Do not silently switch to a pretrained model: show actual retrieved text instead.
    display="The experimental custom model did not produce a validated extractive answer. Here are the retrieved source passages:\n\n"
    display+="\n\n".join(f"[{s['label']}] {s['excerpt']}" for s in passages)
    return display,passages,"extract_fallback"
