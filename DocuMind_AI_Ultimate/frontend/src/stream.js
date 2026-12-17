// Streaming NDJSON parser handles split UTF-8 characters and split network chunks.
export async function streamChat(payload, signal, onEvent) {
  const response = await fetch((import.meta.env?.VITE_API_URL || '')+'/api/chat/stream', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload), signal
  });
  if(!response.ok){
    const body=await response.json().catch(()=>({}));
    throw new Error(typeof body.detail==='string'?body.detail:'Unable to start the answer.');
  }
  if(!response.body)throw new Error('Streaming is unavailable in this browser.');
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let buffer='', result=null;
  function parse(line){
    if(!line.trim())return;
    const event=JSON.parse(line);
    if(event.type==='error')throw new Error(event.message||'Answer generation failed.');
    if(event.type==='done')result=event.result;
    onEvent(event);
  }
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split('\n');
      buffer=lines.pop();
      for(const line of lines)parse(line);
    }
    buffer+=decoder.decode();
    parse(buffer);
    if(!result)throw new Error('Connection closed before the answer finished.');
    return result;
  }finally{
    try{await reader.cancel()}catch{}
    reader.releaseLock();
  }
}
