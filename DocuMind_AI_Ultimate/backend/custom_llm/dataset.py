"""Original synthetic extractive QA data plus optional JSONL user examples."""
import random
import json
from pathlib import Path
from .tokenizer import TOKENIZER as T

def synthetic(seed,count):
    rng=random.Random(seed)
    subjects=["Aster","Banyan","Cedar","Delta","Ember","Fern","Granite","Harbor","Iris","Juniper","Kite","Lotus"]
    for i in range(count):
        name=rng.choice(subjects)
        field=rng.choice(["leave","price","time","color","city","allowance","capacity","deadline"])
        n=rng.randint(1,99)
        if field=="leave":
            value=f"{n} days"; text=f"{name} employees receive {value} of paid leave."; q=f"How much paid leave do {name} employees receive?"
        elif field=="price":
            value=f"{n*100} rupees"; text=f"The price of the {name} plan is {value}.";q=f"What is the price of the {name} plan?"
        elif field=="time":
            value=f"{n%12+1}:00 PM";text=f"The {name} meeting starts at {value}.";q=f"When does the {name} meeting start?"
        elif field=="color":
            value=rng.choice(["blue","green","red","purple","orange"]);text=f"The {name} folder is {value}.";q=f"What color is the {name} folder?"
        elif field=="city":
            value=rng.choice(["Chennai","Madurai","Erode","Salem","Coimbatore","Trichy"]);text=f"The {name} office is located in {value}.";q=f"Where is the {name} office?"
        elif field=="allowance":
            value=f"{n*500} rupees";text=f"The {name} annual training allowance is {value}.";q=f"What is the {name} annual training allowance?"
        elif field=="capacity":
            value=f"{n} people";text=f"The {name} hall can accommodate {value}.";q=f"What is the capacity of the {name} hall?"
        else:
            value=f"{n} calendar days";text=f"The {name} report is due within {value}.";q=f"When is the {name} report due?"
        # Add variation, distractors and deliberately unanswerable questions.
        distract=f"The {rng.choice(subjects)} project has {rng.randint(1,99)} files."
        passages=[{"label":"S1","excerpt":text},{"label":"S2","excerpt":distract}]
        answer="S1|"+value
        if rng.random()<0.45:
            passages=[{"label":"S1","excerpt":distract},{"label":"S2","excerpt":text}]
            answer="S2|"+value
        if rng.random()<0.12:
            q=f"Who is the CEO of {name}?"
            answer="NONE"
        yield {"question":q,"passages":passages,"answer":answer}

def custom_examples(path):
    if path:
        with Path(path).open(encoding="utf-8") as f:
            for number,line in enumerate(f,1):
                if not line.strip():continue
                item=json.loads(line)
                if not isinstance(item.get("question"),str) or not isinstance(item.get("passages"),list) or not isinstance(item.get("answer"),str):
                    raise ValueError(f"Invalid JSONL example on line {number}")
                for passage in item["passages"]:
                    if not isinstance(passage.get("label"),str) or not isinstance(passage.get("excerpt"),str):
                        raise ValueError(f"Invalid passage on line {number}")
                if item["answer"]!="NONE":
                    label,sep,value=item["answer"].partition("|")
                    if not sep or not value.strip() or not any(p["label"]==label and value in p["excerpt"] for p in item["passages"]):
                        raise ValueError(f"Answer must be copied exactly from the labeled passage on line {number}")
                yield item

def qa_tokens(example,context):
    answer=T.encode(example["answer"])[:min(63,context//4)]+[T.EOS]
    prompt=T.prompt(example["question"],example["passages"],context-len(answer))
    tokens=prompt+answer
    x=tokens[:-1]
    y=tokens[1:]
    # Mask prompt tokens: supervise the answer and EOS only.
    y[:len(prompt)-1]=[-100]*(len(prompt)-1)
    return x,y

def language_windows(directory,context):
    """Optional next-token pretraining on user's own UTF-8 TXT files."""
    if not directory:return
    for path in sorted(Path(directory).rglob("*.txt")):
        raw=[T.BOS]+T.encode(path.read_text(encoding="utf-8",errors="replace"))+[T.EOS]
        for i in range(0,len(raw)-1,context):
            tokens=raw[i:i+context+1]
            if len(tokens)>1:yield tokens[:-1],tokens[1:]
