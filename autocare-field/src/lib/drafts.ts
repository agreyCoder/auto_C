import AsyncStorage from "@react-native-async-storage/async-storage";
import { rpc } from "./supabase";
import { createNoteOutbox } from "./noteOutbox";
export type { QueuedNote } from "./noteOutbox";
const outbox=createNoteOutbox(AsyncStorage,async note=>{await rpc("save_job_note",{p_id:note.id,p_job:note.job,p_body:note.body})});
export const queueNote=outbox.queue;
export const flushNotes=outbox.flush;
