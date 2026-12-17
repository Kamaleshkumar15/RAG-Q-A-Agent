"""A decoder-only causal Transformer initialized from random PyTorch weights."""
from dataclasses import dataclass
import torch
from torch import nn
from torch.nn import functional as F

@dataclass
class ModelConfig:
    vocab_size:int=260
    context:int=768
    width:int=128
    layers:int=4
    heads:int=4
    dropout:float=0.05

class Attention(nn.Module):
    def __init__(self,cfg):
        super().__init__()
        if cfg.width%cfg.heads: raise ValueError("width must be divisible by heads")
        self.heads=cfg.heads
        self.head_dim=cfg.width//cfg.heads
        self.qkv=nn.Linear(cfg.width,3*cfg.width,bias=False)
        self.proj=nn.Linear(cfg.width,cfg.width,bias=False)
        self.dropout=cfg.dropout

    def forward(self,x,past=None):
        b,t,c=x.shape
        q,k,v=self.qkv(x).chunk(3,dim=-1)
        reshape=lambda z:z.reshape(b,t,self.heads,self.head_dim).transpose(1,2)
        q,k,v=map(reshape,(q,k,v))
        if past is not None:
            k=torch.cat((past[0],k),dim=2)
            v=torch.cat((past[1],v),dim=2)
            if t!=1: raise ValueError("Cached generation requires a single next token.")
        out=F.scaled_dot_product_attention(q,k,v,is_causal=past is None,dropout_p=self.dropout if self.training else 0.0)
        return self.proj(out.transpose(1,2).contiguous().view(b,t,c)),(k,v)

class Block(nn.Module):
    def __init__(self,cfg):
        super().__init__()
        self.norm1=nn.LayerNorm(cfg.width)
        self.attn=Attention(cfg)
        self.norm2=nn.LayerNorm(cfg.width)
        self.ff=nn.Sequential(nn.Linear(cfg.width,4*cfg.width),nn.GELU(),nn.Linear(4*cfg.width,cfg.width),nn.Dropout(cfg.dropout))
    def forward(self,x,past=None):
        a,kv=self.attn(self.norm1(x),past)
        x=x+a
        return x+self.ff(self.norm2(x)),kv

class TinyGPT(nn.Module):
    def __init__(self,cfg):
        super().__init__()
        self.cfg=cfg
        self.token=nn.Embedding(cfg.vocab_size,cfg.width)
        self.position=nn.Embedding(cfg.context,cfg.width)
        self.blocks=nn.ModuleList(Block(cfg) for _ in range(cfg.layers))
        self.norm=nn.LayerNorm(cfg.width)
        self.head=nn.Linear(cfg.width,cfg.vocab_size,bias=False)
        self.apply(self._initialize)
        self.head.weight=self.token.weight
    @staticmethod
    def _initialize(module):
        if isinstance(module,(nn.Linear,nn.Embedding)):
            nn.init.normal_(module.weight,mean=0,std=0.02)
            if isinstance(module,nn.Linear) and module.bias is not None:
                nn.init.zeros_(module.bias)
    def forward(self,tokens,cache=None):
        past_len=0 if cache is None else cache[0][0].shape[2]
        t=tokens.size(1)
        if past_len+t>self.cfg.context: raise ValueError("Context window exceeded")
        pos=torch.arange(past_len,past_len+t,device=tokens.device)
        x=self.token(tokens)+self.position(pos)
        next_cache=[]
        for i,block in enumerate(self.blocks):
            x,kv=block(x,None if cache is None else cache[i])
            next_cache.append(kv)
        return self.head(self.norm(x)),next_cache

    @torch.inference_mode()
    def generate(self,prompt,max_new_tokens=64,eos=258):
        self.eval()
        device=next(self.parameters()).device
        token=torch.tensor([prompt],dtype=torch.long,device=device)
        cache=None
        result=[]
        for _ in range(min(max_new_tokens,self.cfg.context-len(prompt))):
            logits,cache=self(token,cache)
            scores=logits[0,-1].clone()
            scores[256]=float("-inf")
            scores[257]=float("-inf")
            scores[259]=float("-inf")
            next_id=int(scores.argmax())
            if next_id==eos: break
            result.append(next_id)
            token=torch.tensor([[next_id]],dtype=torch.long,device=device)
        return result

    def count_parameters(self):
        return sum(p.numel() for p in self.parameters())
