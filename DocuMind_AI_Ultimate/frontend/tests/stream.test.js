import test from 'node:test';
import assert from 'node:assert/strict';
import {streamChat} from '../src/stream.js';
test('parses fragmented JSON lines and UTF-8 Tamil text',async()=>{
  const data=[{type:'status',message:'Searching'},{type:'token',text:'வணக்கம்'},{type:'done',result:{answer:'வணக்கம்'}}];
  const bytes=new TextEncoder().encode(data.map(x=>JSON.stringify(x)).join('\n')+'\n');
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=3)c.enqueue(bytes.slice(i,i+3));c.close()}}));
  try{const seen=[];const result=await streamChat({},undefined,e=>seen.push(e));assert.deepEqual(seen,data);assert.equal(result.answer,'வணக்கம்')}finally{globalThis.fetch=original}
});
test('rejects incomplete stream',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response('{"type":"token","text":"partial"}\n');
  try{await assert.rejects(streamChat({},undefined,()=>{}),/closed before/)}finally{globalThis.fetch=original}
});
