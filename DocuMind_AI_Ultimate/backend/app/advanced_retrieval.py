"""Hybrid retrieval: semantic dense search, FTS5 BM25, reciprocal rank fusion and neural reranking."""
from functools import lru_cache
import os
from . import store

@lru_cache(maxsize=1)
def cross_encoder():
    from sentence_transformers import CrossEncoder
    return CrossEncoder(os.getenv("RERANKER_MODEL","cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"),device="cpu",max_length=512)

def reciprocal_rank_fusion(rankings, constant=60):
    scores, documents = {}, {}
    for ranking in rankings:
        for i, doc in enumerate(ranking, 1):
            key = doc.metadata["chunk_id"]
            documents[key] = doc
            scores[key] = scores.get(key,0) + 1/(constant+i)
    return [(documents[key],scores[key]) for key in sorted(scores,key=lambda k:(-scores[k],k))]

def hybrid_search(question, queries, doc_ids, top_k=6, advanced=True, overview=False):
    k = min(30,max(top_k,int(os.getenv("CANDIDATE_K","12"))))
    rankings=[]
    seen_queries=list(dict.fromkeys(q.strip()[:1500] for q in queries if q.strip()))[:4]
    dense_count=keyword_count=0
    for query in seen_queries:
        dense=store.retrieve(query,doc_ids,k if advanced else top_k)
        rankings.append(dense)
        dense_count+=len(dense)
        if advanced:
            lexical=store.prepared_search(query,doc_ids,k)
            rankings.append(lexical)
            keyword_count+=len(lexical)
    fused=reciprocal_rank_fusion(rankings)[:max(k,top_k)]
    reranked=False
    warning=None
    if advanced and fused and os.getenv("RERANKER_ENABLED","true").lower()=="true":
        try:
            scores=cross_encoder().predict([(question,d.page_content) for d,_ in fused],show_progress_bar=False)
            fused=[item for _,item in sorted(zip(scores,fused),key=lambda pair:float(pair[0]),reverse=True)]
            reranked=True
        except Exception:
            # Preserve usable retrieval and expose degraded mode to the user.
            warning="Neural reranker unavailable; reciprocal rank fusion used instead."
    selected=[doc for doc,_ in fused[:top_k]]
    if overview:
        extras=store.document_overview(doc_ids)
        # Include at least one passage from each selected file, within a bounded context.
        represented={d.metadata["document_id"] for d in selected}
        for d in extras:
            if d.metadata["document_id"] not in represented and len(selected)<12:
                selected.append(d); represented.add(d.metadata["document_id"])
    return selected,{"queries":seen_queries,"dense_hits":dense_count,"keyword_hits":keyword_count,
                     "fused_candidates":len(fused),"reranked":reranked,"warning":warning,"selected_passages":len(selected)}
