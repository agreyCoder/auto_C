import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import * as DocumentPicker from "expo-document-picker";
import { randomUUID } from "expo-crypto";
import {
  Page,
  Card,
  Heading,
  Body,
  Field,
  Button,
  Notice,
  Busy,
  styles,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Message, Attachment, Job } from "../../lib/models";
import { rpc, signed, upload } from "../../lib/supabase";
import { View } from "react-native";
export default function ChatScreen() {
  const { id, job } = useLocalSearchParams<{ id: string; job: string }>();
  const { session, t } = useSession();
  const list = useList<Message>("messages", { conversation_id: id });
  const attachmentSignal = useList<Attachment>("message_attachments", {
    job_id: job,
  });
  const jobs=useList<Job>("job_assignments",{id:job});
  const readOnly=!jobs.data[0]||["closed","cancelled","expired","disputed"].includes(jobs.data[0].status);
  const [attachmentData,setAttachmentData]=useState<Attachment[]>([]);
  const [attachmentError,setAttachmentError]=useState("");
  const messageIds=JSON.stringify(list.data.map(m=>m.id));
  const attachmentGeneration=useRef(0);
  const refreshAttachments=useCallback(async()=>{const serial=++attachmentGeneration.current;try{const ids=JSON.parse(messageIds) as string[];const all:Attachment[]=[];for(let offset=0;offset<ids.length;offset+=300)all.push(...await rpc<Attachment[]>("field_message_attachments",{p_conversation:id,p_messages:ids.slice(offset,offset+300)}));if(serial===attachmentGeneration.current){setAttachmentData(all);setAttachmentError("")}}catch(e){if(serial===attachmentGeneration.current)setAttachmentError((e as Error).message)}},[id,messageIds]);
  const invalidateAttachments=useCallback(()=>{attachmentGeneration.current++},[]);
  useEffect(()=>{void Promise.resolve().then(refreshAttachments);return invalidateAttachments},[refreshAttachments,attachmentSignal.data,invalidateAttachments]);
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(0);
  const pendingRequest=useRef<{id:string;body:string;input:string;file?:DocumentPicker.DocumentPickerAsset;path?:string;uploaded:boolean}|null>(null);
  const sendLock=useRef(false);
  useEffect(()=>{let alive=true;void rpc<number>("job_unread_count",{p_conversation:id}).then(n=>{if(alive)setUnread(n)}).catch(e=>{if(alive)setMessage(e.message)});return()=>{alive=false}},[id,session?.user.id,list.data]);
  async function send(attach=false){
    if(!session||readOnly||sendLock.current)return;
    sendLock.current=true;setBusy(true);setMessage("");
    try{
      const input=body;
      let request=pendingRequest.current;
      if(!request||request.input!==input){
        request={id:randomUUID(),body:input.trim(),input,uploaded:false};
        if(attach){const chosen=await DocumentPicker.getDocumentAsync({type:["application/pdf","image/jpeg","image/png"],copyToCacheDirectory:true});if(chosen.canceled)return;request.file=chosen.assets[0];request.path=`${job}/${session.user.id}/${request.id}/${request.file.name.replace(/[^a-zA-Z0-9.]/g,"_")}`;request.body=request.body||request.file.name;}
        pendingRequest.current=request;
      }
      if(request.body.length<1||request.body.length>4000)throw new Error("Message must contain 1 to 4000 characters");
      if(request.file&&request.path&&!request.uploaded){await upload("job-attachments",request.path,request.file.uri,request.file.mimeType||"application/pdf",true);request.uploaded=true;}
      await rpc("send_field_message",{p_id:request.id,p_conversation:id,p_body:request.body,p_path:request.path??null});
      if(pendingRequest.current===request)pendingRequest.current=null;
      setBody(current=>current===input?"":current);
      await list.refresh();await refreshAttachments();
    }catch(e){setMessage((e as Error).message)}finally{sendLock.current=false;setBusy(false)}
  }
  return (
    <Page title={t("messages")} onRefresh={list.refresh}>
      <Notice message={message || list.error || attachmentError || attachmentSignal.error || jobs.error} />
      {unread > 0 && (
        <Card>
          <Heading>
            {unread} {t("unread")}
          </Heading>
          <Button
            title={t("markRead")}
            secondary
            onPress={() => {
              void rpc("mark_job_messages_read", { p_conversation: id })
                .then(() => setUnread(0))
                .catch((e) => setMessage(e.message));
            }}
          />
        </Card>
      )}
      {list.loading ? (
        <Busy />
      ) : (
        [...list.data].reverse().map((m) => (
          <View
            key={m.id}
            style={{
              marginLeft: m.sender_id === session?.user.id ? 35 : 0,
              marginRight: m.sender_id !== session?.user.id ? 35 : 0,
            }}
          >
            <Card tint={m.sender_id === session?.user.id}>
              <Body>{m.body}</Body>
              <Body>{new Date(m.created_at).toLocaleString()}</Body>
              {attachmentData
                .filter((a) => a.message_id === m.id)
                .map((a) => (
                  <Button
                    key={a.id}
                    title={t("attach")}
                    secondary
                    onPress={() => {
                      void signed("job-attachments", a.object_path)
                        .then((url) => Linking.openURL(url))
                        .catch((e) => setMessage(e.message));
                    }}
                  />
                ))}
            </Card>
          </View>
        ))
      )}
      {list.more && (
        <Button
          title={t("loadMore")}
          secondary
          onPress={() => list.loadMore()}
        />
      )}
      <Card>
        <Field
          label={t("messages")}
          multiline
          value={body}
          onChange={(s) => {
            setBody(s);
            if(!sendLock.current)pendingRequest.current=null;
          }}
        />
        <View style={styles.row}>
          <Button
            title={t("send")}
            disabled={busy || readOnly || !body.trim()}
            onPress={() => send()}
          />
          <Button
            title={t("attach")}
            secondary
            disabled={busy || readOnly}
            onPress={() => send(true)}
          />
        </View>
      </Card>
    </Page>
  );
}
