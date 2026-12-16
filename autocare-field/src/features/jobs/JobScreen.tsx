import React, { useState, useEffect, useCallback, useRef } from "react";
import { Ionicons } from "@expo/vector-icons";
import { View, Text, Pressable, Image, AppState } from "react-native";
import { useLocalSearchParams, router, useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import {
  Page,
  Card,
  Heading,
  Body,
  Button,
  Badge,
  Field,
  Notice,
  Busy,
  styles,
  C,
  IconTile,
  SectionRow,
  Segments,
  JobSteps,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import {
  Job,
  Checklist,
  Note,
  Photo,
  Event,
  Contact,
  Charge,
  ChargeItem,
  Earning,
} from "../../lib/models";
import { rpc, query, signed, upload } from "../../lib/supabase";
import { money, total } from "../../lib/money";
import { NoteSyncError } from "../../lib/noteOutbox";
import { navigationUrl } from "../../lib/navigation";
import { queueNote, flushNotes } from "../../lib/drafts";
export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, worker, roles, t } = useSession();
  const jobs = useList<Job>("job_assignments", { id });
  const checks = useList<Checklist>("job_checklist_items", { job_id: id }, "");
  const notes = useList<Note>("job_work_notes", { job_id: id });
  const photos = useList<Photo>("job_photos", { job_id: id });
  const events = useList<Event>("job_status_events", { job_id: id });
  const charges = useList<Charge>("extra_charge_requests", { job_id: id });
  const earnings = useList<Earning>("worker_earnings", { job_id: id });
  const reviews = useList<{ rating: number; body: string }>(
    "field_job_reviews",
    { job_id: id },
  );
  const [reviewing, setReviewing] = useState(false);
  const [paymentView, setPaymentView] = useState(false);
  const [records, setRecords] = useState(false);
  const [rating, setRating] = useState("5");
  const [reviewBody, setReviewBody] = useState("");
  const [contact, setContact] = useState<Contact | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [workNote, setWorkNote] = useState("");
  const [summary, setSummary] = useState("");
  const [manual, setManual] = useState("");
  const [sharing, setSharing] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [chargeItems, setChargeItems] = useState<Record<string, ChargeItem[]>>(
    {},
  );
  const [now, setNow] = useState(() => Date.now());
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const noteId = useRef<string | null>(null);
  const draftWrites=useRef<Promise<unknown>>(Promise.resolve());
  const actionLock=useRef(false);
  const job = jobs.data[0];
  const isWorker = job?.worker_id === session?.user.id;
  const isCustomer = job?.customer_id === session?.user.id;
  const active =
    job &&
    [
      "accepted",
      "en_route",
      "arrived",
      "in_progress",
      "awaiting_approval",
    ].includes(job.status);
  const draftKey = "draft:" + session?.user.id + ":" + id;
  const refreshJobs = jobs.refresh,
    refreshChecks = checks.refresh,
    refreshNotes = notes.refresh,
    refreshPhotos = photos.refresh,
    refreshEvents = events.refresh,
    refreshCharges = charges.refresh,
    refreshEarnings = earnings.refresh;
  const refresh = useCallback(async () => {
    await Promise.all([
      refreshJobs(),
      refreshChecks(),
      refreshNotes(),
      refreshPhotos(),
      refreshEvents(),
      refreshCharges(),
      refreshEarnings(),
    ]);
  }, [
    refreshJobs,
    refreshChecks,
    refreshNotes,
    refreshPhotos,
    refreshEvents,
    refreshCharges,
    refreshEarnings,
  ]);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(draftKey).then((d) => {
      if (d && alive) {
        try {
          const parsed = JSON.parse(d) as { id: string; body: string };
          noteId.current = parsed.id;
          setWorkNote(parsed.body);
        } catch {
          setWorkNote(d);
        }
      }
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id, draftKey]);
  useEffect(()=>{let alive=true;
    void rpc<Contact[]>("job_contact",{p_job:id}).then(data=>{if(alive)setContact(data[0]||null)}).catch(()=>{if(alive)setContact(null)});
    return()=>{alive=false};
  },[id,session?.user.id,worker?.verification_status,roles,job?.status,jobs.connectedVersion]);
  useEffect(() => {
    let alive = true;
    Promise.all(
      photos.data.map(
        async (p) => [p.id, await signed("job-photos", p.object_path)] as const,
      ),
    )
      .then((entries) => {
        if (alive) setPhotoUrls(Object.fromEntries(entries));
      })
      .catch((e) => setMessage(e.message));
    return () => {
      alive = false;
    };
  }, [photos.data]);
  useEffect(() => {
    let alive = true;
    Promise.all(
      charges.data.map(
        async (c) =>
          [
            c.id,
            await query<ChargeItem>(
              "extra_charge_items",
              { request_id: c.id },
              0,
              30,
              "",
            ),
          ] as const,
      ),
    )
      .then((entries) => {
        if (alive) setChargeItems(Object.fromEntries(entries));
      })
      .catch((e) => setMessage(e.message));
    return () => {
      alive = false;
    };
  }, [charges.data]);
  useEffect(() => {
    if (!session) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active")
        void flushNotes(session.user.id)
          .then(notes.refresh)
          .catch((e) => setMessage(e.message));
    });
    return () => sub.remove();
  }, [session, notes.refresh]);
  const clearSentDraft=useCallback(async (key:string)=>{
    if(noteId.current!==key)return;
    noteId.current=null;setWorkNote("");
    draftWrites.current=draftWrites.current.catch(()=>{}).then(()=>AsyncStorage.removeItem(draftKey));
    await draftWrites.current;
  },[draftKey]);
  useEffect(() => {
    if (!session || notes.connectedVersion === 0) return;
    void flushNotes(session.user.id)
      .then(async (sent) => {
        if (noteId.current && sent.includes(noteId.current)) {
          await clearSentDraft(noteId.current);
        }
        await refreshNotes();
      })
      .catch((e) => setMessage(e.message));
  }, [session, notes.connectedVersion, draftKey, refreshNotes,clearSentDraft]);
  const locationGeneration=useRef(0);
  const stop = useCallback(() => {
    locationGeneration.current++;
    watcher.current?.remove();
    watcher.current = null;
    setSharing(false);
    void rpc("stop_job_location", { p_job: id }).catch(() => {});
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (state) => {
        if (state !== "active") stop();
      });
      return () => {
        sub.remove();
        stop();
      };
    }, [stop]),
  );
  useEffect(() => {
    if (
      job &&
      !["en_route", "arrived", "in_progress", "awaiting_approval"].includes(
        job.status,
      ) &&
      watcher.current
    )
      stop();
  }, [job, stop]);
  async function action(fn: () => Promise<unknown>) {
    if (actionLock.current) return;
    actionLock.current=true;setBusy(true);
    setMessage("");
    try {
      await fn();
      await refresh();
      setMessage(t("saved"));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      actionLock.current=false;setBusy(false);
    }
  }
  async function navigate() {
    if (!job) return;
    if (job.status === "accepted")
      await rpc("transition_field_job", { p_job: id, p_status: "en_route" });
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") setMessage(t("manualArrival"));
    const destination =
      job.latitude != null && job.longitude != null
        ? job.latitude + "," + job.longitude
        : job.location_text + " " + job.city;
    await Linking.openURL(
      navigationUrl(destination,process.env.EXPO_PUBLIC_NAVIGATION_URL_TEMPLATE),
    );
  }
  async function arrive() {
    let coords: Location.LocationObjectCoords | null = null;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status === "granted")
        coords = (
          await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          })
        ).coords;
    } catch {
      /* Manual arrival is validated on the server. */
    }
    await rpc("transition_field_job", {
      p_job: id,
      p_status: "arrived",
      p_reason: manual,
      p_lat: coords?.latitude ?? null,
      p_lng: coords?.longitude ?? null,
    });
  }
  async function share() {
    const generation=++locationGeneration.current;
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") throw new Error(t("manualArrival"));
    watcher.current?.remove();
    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 15000,
        distanceInterval: 25,
      },
      (location) => {
        if(generation!==locationGeneration.current)return;
        void rpc("share_job_location", {
          p_job: id,
          p_lat: location.coords.latitude,
          p_lng: location.coords.longitude,
          p_accuracy: location.coords.accuracy,
        }).catch((e) => {
          setMessage(e.message);
          stop();
        });
      },
      (error) => {
        setMessage(error);
        stop();
      },
    );
    if(generation!==locationGeneration.current || AppState.currentState!=="active"){subscription.remove();return}
    watcher.current=subscription;
    setSharing(true);
  }

  async function saveNote(){
    if(!session||!workNote.trim())return;
    const body=workNote.trim();if(body.length>4000)throw new Error("Work notes must be at most 4000 characters");
    const key=noteId.current||randomUUID();noteId.current=key;
    await draftWrites.current;
    await queueNote(session.user.id,{id:key,job:id,body});
    try{await flushNotes(session.user.id);await clearSentDraft(key)}catch(e){if(e instanceof NoteSyncError&&e.sent.includes(key))await clearSentDraft(key);throw e}
  }
  async function photo(kind: "before" | "after", camera = false) {
    let result: ImagePicker.ImagePickerResult;
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (permission.status !== "granted")
        throw new Error("Camera permission required");
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.75,
      });
    } else
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.75,
      });
    if (result.canceled) return;
    const file = result.assets[0];
    const path =
      id +
      "/" +
      session!.user.id +
      "/" +
      randomUUID() +
      "." +
      (file.mimeType === "image/png" ? "png" : "jpg");
    await upload("job-photos", path, file.uri, file.mimeType || "image/jpeg");
    await rpc("add_job_photo", { p_job: id, p_kind: kind, p_path: path });
  }
  async function chat() {
    const conversations = await query<{ id: string }>(
      "conversations",
      { job_id: id },
      0,
      1,
      "",
    );
    if (!conversations[0]) throw new Error("Conversation unavailable");
    router.push({
      pathname: "/chat/[id]",
      params: { id: conversations[0].id, job: id },
    });
  }
  if (jobs.loading) return <Busy />;
  if (!job)
    return (
      <Page title={t("jobDetails")}>
        <Notice message={jobs.error || t("empty")} />
        <Button title={t("refresh")} onPress={() => jobs.refresh()} />
      </Page>
    );
  const elapsed = job.started_at
    ? Math.max(
        0,
        Math.floor(
          ((job.completed_at ? new Date(job.completed_at).getTime() : now) -
            new Date(job.started_at).getTime()) /
            60000,
        ),
      )
    : 0;
  const done = ["work_completed", "customer_confirmed", "closed"].includes(
    job.status,
  );
  const title = paymentView
    ? t("payment")
    : reviewing || done
      ? "Job Completion"
      : job.status === "en_route"
        ? t("navigation")
        : job.status === "arrived"
          ? "Arrived / Check-in"
          : ["in_progress", "awaiting_approval"].includes(job.status)
            ? t("activeJob")
            : t("jobDetails");
  const photoPanel = (
    <>
      <Heading>{t("photos")}</Heading>
      <View style={styles.row}>
        {(["before", "after"] as const).map((kind) => (
          <View key={kind} style={{ flex: 1, gap: 8 }}>
            <Body>{t(kind)}</Body>
            {photos.data
              .filter((p) => p.kind === kind)
              .map((p) => (
                <View key={p.id}>
                  {photoUrls[p.id] ? (
                    <Image
                      source={{ uri: photoUrls[p.id] }}
                      accessibilityLabel={kind}
                      style={{ height: 135, borderRadius: 10 }}
                    />
                  ) : (
                    <IconTile name="image-outline" />
                  )}
                </View>
              ))}
            {!photos.data.some((p) => p.kind === kind) && (
              <View
                style={{
                  height: 110,
                  borderRadius: 10,
                  backgroundColor: "#F6F1EF",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <IconTile name="camera-outline" />
                <Body>No photo yet</Body>
              </View>
            )}
            {isWorker && active && (
              <Button
                secondary
                title={t(kind)}
                icon="add"
                disabled={busy}
                onPress={() => action(() => photo(kind, kind === "after"))}
              />
            )}
          </View>
        ))}
      </View>
    </>
  );
  const checklist = (
    <Card>
      <Heading>{t("checklist")}</Heading>
      {checks.data.length === 0 && <Body>No checklist items assigned.</Body>}
      {checks.data.map((c) => (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{
            checked: c.done,
            disabled: busy || !isWorker || job.status !== "in_progress",
          }}
          disabled={busy || !isWorker || job.status !== "in_progress"}
          key={c.id}
          onPress={() =>
            action(() =>
              rpc("set_job_check", { p_item: c.id, p_done: !c.done }),
            )
          }
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: C.line,
          }}
        >
          <Text style={{ color: c.done ? C.green : C.primary, fontSize: 23 }}>
            {c.done ? "✓" : "○"}
          </Text>
          <Heading>{c.label}</Heading>
        </Pressable>
      ))}
    </Card>
  );
  const detail = (
    <Card>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <IconTile name="construct" />
        <View style={{ flex: 1 }}>
          <Heading>{job.title}</Heading>
          <Body>Job #{id.slice(0, 8)}</Body>
        </View>
        <Badge status={job.status} />
      </View>
      <SectionRow
        icon="person-outline"
        title={contact?.full_name || job.city}
        detail={contact?.phone || "Contact available after acceptance"}
        trailing={
          <View style={{ flexDirection: "row", gap: 8 }}>
            {contact?.phone && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("call")}
                disabled={busy}
                onPress={() => {
                  void Linking.openURL("tel:" + contact.phone).catch((e) =>
                    setMessage(e.message),
                  );
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: C.primary,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="call" size={18} color="white" />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("messages")}
              disabled={busy}
              onPress={() => action(chat)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: C.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="chatbubble" size={18} color="white" />
            </Pressable>
          </View>
        }
      />
      {contact?.vehicle && (
        <SectionRow icon="car-sport-outline" title={contact.vehicle} />
      )}
      <SectionRow
        icon="location-outline"
        title={job.location_text}
        detail={job.city}
      />
      <SectionRow
        icon="cash-outline"
        title={money(Number(job.base_minor) + Number(job.approved_extra_minor))}
        detail="Agreed job total"
      />
    </Card>
  );
  const payment = (
    <>
      <Card>
        <Heading>{job.title}</Heading>
        <Body>Job #{id.slice(0, 8)}</Body>
        <SectionRow
          icon="location-outline"
          title={job.location_text}
          detail={job.city}
        />
        <Body>{new Date(job.created_at).toLocaleDateString()}</Body>
        <Text style={{ fontSize: 30, fontWeight: "800", color: C.ink }}>
          {money(Number(job.base_minor) + Number(job.approved_extra_minor))}
        </Text>
        <Badge status={job.payment_status} />
      </Card>
      <Card>
        <Heading>Payment status</Heading>
        <SectionRow
          icon="time-outline"
          title={job.payment_status.replaceAll("_", " ")}
          detail="Updated from the shared payment record"
        />
        {earnings.data[0] && (
          <SectionRow
            icon="wallet-outline"
            title={money(earnings.data[0].earned_minor)}
            detail={t("net")}
          />
        )}
        <Body>{t("development")}</Body>
      </Card>
    </>
  );
  return (
    <Page
      title={title}
      variant={paymentView || reviewing || done ? "brand" : "plain"}
      onRefresh={refresh}
    >
      {!paymentView && (reviewing || done) && <JobSteps jobId={id} step={2} />}
      <Notice
        message={
          message ||
          jobs.error ||
          checks.error ||
          notes.error ||
          photos.error ||
          charges.error ||
          earnings.error
        }
      />
      {done && (
        <Segments
          values={["completion", "payment"] as const}
          value={paymentView ? "payment" : "completion"}
          onChange={(v) => setPaymentView(v === "payment")}
          label={(v) => (v === "payment" ? t("payment") : "Completion")}
        />
      )}
      {paymentView ? (
        payment
      ) : (
        <>
          {job.status === "arrived" && (
            <View
              style={{
                backgroundColor: "#EAF6EF",
                padding: 15,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: C.green, fontWeight: "700" }}>
                ✓ You’ve arrived at the customer
              </Text>
            </View>
          )}
          {!(reviewing || done) && detail}
          {isWorker && ["accepted", "en_route"].includes(job.status) && (
            <>
              {job.status === "accepted" && (
                <Card tint>
                  <Heading>Job Instructions</Heading>
                  <Body>{job.issue}</Body>
                  <Body>{t("safety")}</Body>
                </Card>
              )}
              {job.status === "en_route" && (
                <Card>
                  <View
                    style={{
                      height: 230,
                      backgroundColor: "#F4F4EE",
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 16,
                    }}
                  >
                    <IconTile name="map-outline" size={34} />
                    <Heading>{job.location_text}</Heading>
                    <Body>
                      {job.latitude != null && job.longitude != null
                        ? `${job.latitude.toFixed(5)}, ${job.longitude.toFixed(5)}`
                        : job.city}
                    </Body>
                    <Body>Open Maps for the live route</Body>
                  </View>
                  <Body>{t("noEta")}</Body>
                </Card>
              )}
              <Button
                title={
                  job.status === "accepted" ? t("navigate") : t("openMaps")
                }
                icon="navigate-outline"
                disabled={busy}
                onPress={() => action(navigate)}
              />
              {job.status === "en_route" && (
                <>
                  <Field
                    label={t("manualArrival")}
                    value={manual}
                    onChange={setManual}
                  />
                  <Button
                    title={t("arrived")}
                    disabled={busy}
                    onPress={() => action(arrive)}
                  />
                </>
              )}
            </>
          )}
          {isWorker && job.status === "arrived" && (
            <>
              {photoPanel}
              <Button
                title={t("startJob")}
                disabled={busy}
                onPress={() =>
                  action(() =>
                    rpc("transition_field_job", {
                      p_job: id,
                      p_status: "in_progress",
                    }),
                  )
                }
              />
            </>
          )}
          {(["in_progress", "awaiting_approval"].includes(job.status) ||
            reviewing ||
            done) && (
            <>
              {job.started_at && !reviewing && !done && (
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Heading>{t("elapsed")}</Heading>
                  <Badge status={`${elapsed} min`} />
                </View>
              )}
              {(reviewing || done) && photoPanel}
              {checklist}
              {isWorker && active && !reviewing && (
                <Card tint>
                  <Heading>{t("notes")}</Heading>
                  <Field
                    label={t("notes")}
                    multiline
                    value={workNote}
                    onChange={(text) => {
                      setWorkNote(text);
                      noteId.current = randomUUID();
                      const raw=JSON.stringify({id:noteId.current,body:text});
                      draftWrites.current=draftWrites.current.catch(()=>{}).then(()=>AsyncStorage.setItem(draftKey,raw));
                      void draftWrites.current.catch(e=>setMessage(e.message));
                    }}
                  />
                  <Body>{t("draftSaved")}</Body>
                  <Button
                    title={t("saveNote")}
                    disabled={busy || !workNote.trim()}
                    onPress={() => action(saveNote)}
                  />
                  <Button
                    secondary
                    title={t("retry")}
                    onPress={() =>
                      action(async () => {
                        await flushNotes(session!.user.id);
                      })
                    }
                  />
                </Card>
              )}
              {notes.data.map((n) => (
                <Card key={n.id}>
                  <Body>{n.body}</Body>
                  <Body>{new Date(n.created_at).toLocaleString()}</Body>
                </Card>
              ))}
              {!reviewing && !done && photoPanel}
              {charges.data.map((c) => (
                <Card key={c.id} tint>
                  <Heading>{t("charges")}</Heading>
                  <Badge status={c.status} />
                  <Body>{c.reason}</Body>
                  {(chargeItems[c.id] || []).map((i) => (
                    <Body key={i.id}>
                      {i.description} • {i.quantity} × {money(i.unit_minor)}
                    </Body>
                  ))}
                  <Heading>
                    {money(
                      total(
                        (chargeItems[c.id] || []).map((i) => ({
                          quantity: i.quantity,
                          unit_minor: Number(i.unit_minor),
                        })),
                      ),
                    )}
                  </Heading>
                  {isCustomer && c.status === "pending" && (
                    <>
                      <Button
                        title={t("approveCharge")}
                        disabled={busy}
                        onPress={() =>
                          action(() =>
                            rpc("decide_job_charge", {
                              p_request: c.id,
                              p_approve: true,
                            }),
                          )
                        }
                      />
                      <Button
                        secondary
                        title={t("rejectCharge")}
                        disabled={busy}
                        onPress={() =>
                          action(() =>
                            rpc("decide_job_charge", {
                              p_request: c.id,
                              p_approve: false,
                            }),
                          )
                        }
                      />
                    </>
                  )}
                </Card>
              ))}
              {isWorker && job.status === "in_progress" && !reviewing && (
                <>
                  <SectionRow
                    icon="add-circle-outline"
                    title={t("addCharges")}
                    onPress={() =>
                      router.push({ pathname: "/charges/[id]", params: { id } })
                    }
                  />
                  <Button
                    title="Review Job Completion"
                    icon="checkmark-circle-outline"
                    disabled={busy}
                    onPress={() => setReviewing(true)}
                  />
                </>
              )}
              {isWorker && job.status === "in_progress" && reviewing && (
                <Card>
                  <Heading>{t("summary")}</Heading>
                  <Field
                    label={t("summary")}
                    multiline
                    value={summary}
                    onChange={setSummary}
                  />
                  <Body>{t("waitingCustomer")}</Body>
                  <Button
                    title={t("complete")}
                    icon="checkmark-circle-outline"
                    disabled={
                      busy ||
                      checks.data.some((c) => !c.done) ||
                      summary.trim().length < 5
                    }
                    onPress={() =>
                      action(async () => {
                        await flushNotes(session!.user.id);
                        await rpc("transition_field_job", {
                          p_job: id,
                          p_status: "work_completed",
                          p_reason: summary,
                        });
                      })
                    }
                  />
                  <Button
                    secondary
                    title="Back to Active Job"
                    onPress={() => setReviewing(false)}
                  />
                </Card>
              )}
              {job.status === "awaiting_approval" && (
                <Notice message={t("waitingCharges")} />
              )}
              {job.status === "work_completed" && (
                <Card>
                  <Body>{t("waitingCustomer")}</Body>
                  {isCustomer && (
                    <Button
                      title={t("approveCustomer")}
                      disabled={busy}
                      onPress={() =>
                        action(() =>
                          rpc("transition_field_job", {
                            p_job: id,
                            p_status: "customer_confirmed",
                          }),
                        )
                      }
                    />
                  )}
                </Card>
              )}
              {done && (
                <Card>
                  <Heading>{job.title}</Heading>
                  <Body>{job.issue}</Body>
                  <Badge status={job.status} />
                  {events.data
                    .filter((e) => e.status === "work_completed" && e.reason)
                    .map((e) => (
                      <Body key={e.id}>{e.reason}</Body>
                    ))}
                </Card>
              )}
            </>
          )}
        </>
      )}
      {isWorker &&
        ["en_route", "arrived", "in_progress", "awaiting_approval"].includes(
          job.status,
        ) &&
        !reviewing && (
          <SectionRow
            icon="location-outline"
            title={sharing ? t("locationSharing") : t("shareLocation")}
            onPress={() => (sharing ? stop() : action(share))}
            trailing={
              <Text style={{ color: C.primary, fontWeight: "700" }}>
                {sharing ? t("stopLocation") : t("shareLocation")}
              </Text>
            }
          />
        )}
      {!done && (
        <Button
          secondary
          title={paymentView ? "Back to Job" : t("payment")}
          onPress={() => setPaymentView(!paymentView)}
        />
      )}
      {reviews.data.map((r, i) => (
        <Card key={i}>
          <Heading>{"★".repeat(r.rating)}</Heading>
          <Body>{r.body}</Body>
        </Card>
      ))}
      {isCustomer &&
        ["customer_confirmed", "closed"].includes(job.status) &&
        reviews.data.length === 0 && (
          <Card>
            <Field
              label="Rating 1–5"
              numeric
              value={rating}
              onChange={setRating}
            />
            <Field
              label={t("review")}
              multiline
              value={reviewBody}
              onChange={setReviewBody}
            />
            <Button
              title={t("send")}
              disabled={busy}
              onPress={() =>
                action(async () => {
                  await rpc("review_field_job", {
                    p_job: id,
                    p_rating: Number(rating),
                    p_body: reviewBody,
                  });
                  await reviews.refresh();
                })
              }
            />
          </Card>
        )}
      <SectionRow
        icon="time-outline"
        title={t("timeline")}
        onPress={() => setRecords(!records)}
      />
      {records &&
        events.data.map((e) => (
          <Card key={e.id}>
            <Badge status={e.status} />
            <Body>{new Date(e.created_at).toLocaleString()}</Body>
            {e.reason && <Body>{e.reason}</Body>}
          </Card>
        ))}
    </Page>
  );
}
