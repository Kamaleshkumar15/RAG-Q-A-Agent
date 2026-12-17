"""Upload-time SQLite FTS5 passage index; local search needs no LLM or embedding call."""
import re
from collections import Counter

STOP=set("a an the of and or is are was were be been being to for from in on at by with how what which when where who whom whose do does did can could would should will may please tell me give explain about many much have has had it they them their that this these those as your you".split())

def tokens(text):
    return [v for v in re.findall(r"[^\W_]+",text.casefold(),re.UNICODE) if v not in STOP and len(v)>1]

def schema(conn):
    conn.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS prepared_fts USING fts5(
      chunk_id UNINDEXED, document_id UNINDEXED, filename UNINDEXED, location UNINDEXED,
      content, tokenize='unicode61'
    )""")
    conn.execute("CREATE TABLE IF NOT EXISTS prepared_documents (document_id TEXT PRIMARY KEY)")

def write_index(conn,doc_id,chunks):
    """Same SQLite transaction as document catalog; chunks already read at upload."""
    conn.execute("DELETE FROM prepared_fts WHERE document_id=?",(doc_id,))
    conn.executemany("INSERT INTO prepared_fts(chunk_id,document_id,filename,location,content) VALUES(?,?,?,?,?)",[
        (c.metadata["chunk_id"],doc_id,c.metadata["filename"],c.metadata["location"],c.page_content) for c in chunks
    ])
    conn.execute("INSERT OR REPLACE INTO prepared_documents(document_id) VALUES(?)",(doc_id,))

def remove_index(conn,doc_id):
    conn.execute("DELETE FROM prepared_fts WHERE document_id=?",(doc_id,))
    conn.execute("DELETE FROM prepared_documents WHERE document_id=?",(doc_id,))

def search(conn,question,ids,k):
    from langchain_core.documents import Document
    terms=list(dict.fromkeys(tokens(question)))[:24]
    if not terms or not ids:return []
    query=" OR ".join('"'+term+'"' for term in terms)
    placeholders=",".join("?" for _ in ids)
    rows=conn.execute(f"""SELECT chunk_id,document_id,filename,location,content FROM prepared_fts
        WHERE prepared_fts MATCH ? AND document_id IN ({placeholders})
        ORDER BY bm25(prepared_fts) LIMIT ?""",(query,*ids,k)).fetchall()
    return [Document(page_content=r["content"],metadata={key:r[key] for key in ("chunk_id","document_id","filename","location")}) for r in rows]

def answer_snippets(question,docs,limit=3):
    """Return exact matching source sentences, not made-up or synthesized answers."""
    query=set(tokens(question))
    if not query:return []
    candidates=[]
    number_question=bool(re.search(r"\b(how many|how much|what (?:is|are) the (?:amount|price|cost|number|duration|allowance))\b",question,re.I))
    date_question=bool(re.search(r"\b(when|date|time|deadline)\b",question,re.I))
    # Prefer uncommon query terms using passage-frequency weighting.
    freqs=Counter(term for doc in docs for term in set(tokens(doc.page_content)) & query)
    for rank,doc in enumerate(docs):
        for sentence in re.split(r"(?<=[.!?])\s+|\n+",doc.page_content):
            sentence=sentence.strip()
            if not sentence:continue
            matching=query & set(tokens(sentence))
            if not matching:continue
            coverage=len(matching)/len(query)
            if len(query)>=3 and len(matching)<2:continue
            score=sum(1/(1+freqs[t]) for t in matching)+coverage*2
            if (number_question or date_question) and re.search(r"\d",sentence):score+=0.4
            score-=rank*.015
            candidates.append((score,sentence,doc))
    chosen=[];seen=set()
    for score,sentence,doc in sorted(candidates,key=lambda x:-x[0]):
        key=sentence.casefold()
        if key in seen:continue
        seen.add(key)
        # Preserve exact text (including full sentence) and source context.
        chosen.append((sentence,doc))
        if len(chosen)>=limit:break
    return chosen
