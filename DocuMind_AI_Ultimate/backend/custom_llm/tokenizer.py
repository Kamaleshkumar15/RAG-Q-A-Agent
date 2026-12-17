"""Dependency-free UTF-8 byte tokenizer with four control tokens."""
class ByteTokenizer:
    PAD, BOS, EOS, ANSWER = 256, 257, 258, 259
    vocab_size = 260

    def encode(self, text):
        return list(text.encode("utf-8",errors="replace"))

    def decode(self, tokens):
        return bytes(int(t) for t in tokens if 0 <= int(t) < 256).decode("utf-8",errors="replace")

    def prompt(self, question, passages, budget):
        # Truncate *bytes* consistently while preserving input framing.
        q=self.encode(question)[:min(240,max(16,budget//3))]
        prefix=[self.BOS]+self.encode("Question: ")+q+self.encode("\nSources:\n")
        remaining=max(0,budget-len(prefix)-1)
        pieces=[]
        for i,p in enumerate(passages):
            header=self.encode(p["label"]+": ")
            share=remaining//max(1,len(passages)-i)
            if share<=len(header)+1:
                break
            chunk=self.encode(p["excerpt"])[:share-len(header)-1]
            pieces.extend(header+chunk+[10])
            remaining-=len(header)+len(chunk)+1
        return (prefix+pieces+[self.ANSWER])[:budget]

TOKENIZER=ByteTokenizer()
