export type WorkerRole = string;
export type JobStatus =
  | "requested"
  | "offered"
  | "accepted"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "awaiting_approval"
  | "work_completed"
  | "customer_confirmed"
  | "closed"
  | "cancelled"
  | "expired"
  | "disputed";
export interface Worker {
  worker_id: string;
  city: string;
  service_area: string;
  verification_status: "under_review" | "approved" | "rejected";
  rejection_reason: string | null;
  independent: boolean;
}
export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
}
export interface Role {
  role: WorkerRole;
  approved: boolean;
}
export interface Availability {
  worker_id: string;
  online: boolean;
}
export interface Offer {
  id: string;
  job_id: string;
  title: string;
  approx_location: string;
  vehicle_summary: string;
  proposed_minor: number;
  deadline: string;
  status: string;
}
export interface Job {
  id: string;
  worker_id: string | null;
  customer_id: string;
  business_id: string | null;
  title: string;
  issue: string;
  city: string;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  status: JobStatus;
  base_minor: number;
  approved_extra_minor: number;
  payment_status: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}
export interface Earning {
  id: string;
  job_id: string;
  gross_minor: number;
  earned_minor: number;
  created_at: string;
}
export interface Payout {
  id: string;
  amount_minor: number;
  status: string;
  reference: string | null;
  created_at: string;
}
export interface Document {
  id: string;
  kind: string;
  object_path: string;
  created_at: string;
}
export interface Checklist {
  id: string;
  label: string;
  done: boolean;
}
export interface Note {
  id: string;
  body: string;
  created_at: string;
}
export interface Photo {
  id: string;
  kind: string;
  object_path: string;
}
export interface Event {
  id: number;
  status: string;
  reason: string | null;
  created_at: string;
}
export interface Charge {
  id: string;
  reason: string;
  status: string;
  created_at: string;
}
export interface ChargeItem {
  id: string;
  description: string;
  quantity: number;
  unit_minor: number;
}
export interface Contact {
  full_name: string;
  phone: string | null;
  vehicle: string;
}
export interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}
export interface Attachment {
  id: string;
  message_id: string;
  object_path: string;
}
export interface Notification {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}
