export type QueuedNote = {id:string;job:string;body:string};
export interface NoteStorage {getAllKeys():Promise<readonly string[]>;getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>;removeItem(key:string):Promise<void>}
export class NoteSyncError extends Error {
  sent:string[];failures:string[];
  constructor(sent:string[],failures:string[]){super(failures.join("; "));this.name="NoteSyncError";this.sent=sent;this.failures=failures}
}
export function createNoteOutbox(storage:NoteStorage,send:(note:QueuedNote)=>Promise<void>){
  const locks=new Map<string,Promise<string[]>>();
  async function queue(user:string,note:QueuedNote){
    const key=`note-queue:${user}:${note.id}`,raw=JSON.stringify(note),previous=await storage.getItem(key);
    if(previous&&previous!==raw)throw new Error("A queued note cannot change its retry ID");
    await storage.setItem(key,raw);
  }
  async function flush(user:string):Promise<string[]>{
    const pending=locks.get(user);if(pending)return pending;
    const task=(async()=>{const sent:string[]=[],failures:string[]=[];
      const keys=(await storage.getAllKeys()).filter(k=>k.startsWith(`note-queue:${user}:`));
      for(const key of keys){
        const raw=await storage.getItem(key);if(!raw)continue;
        try{const note=JSON.parse(raw) as QueuedNote;
          if(!note.id||!note.job||!note.body)throw new Error("Invalid saved note");
          await send(note);
          if(await storage.getItem(key)===raw)await storage.removeItem(key);
          sent.push(note.id);
        }catch(e){failures.push((e as Error).message)}
      }
      if(failures.length)throw new NoteSyncError(sent,failures);return sent;
    })();locks.set(user,task);
    try{return await task}finally{locks.delete(user)}
  }
  return {queue,flush};
}
