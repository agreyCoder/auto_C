/** Shared contract models. Money is integer minor units; never a decimal price. */
export type UUID = string;
export type BookingStatus =
  | "requested"
  | "accepted"
  | "rescheduled"
  | "in_progress"
  | "completion_pending"
  | "completed"
  | "declined"
  | "cancelled";
export type OrderStatus =
  "requested" | "accepted" | "processing" | "ready" | "completed" | "cancelled";
export type PaymentStatus =
  "created" | "pending" | "processing" | "verified" | "failed" | "refunded";
export interface CustomerVehicle {
  id: UUID;
  owner_id: UUID;
  make: string;
  model: string;
  year: number;
  trim: string | null;
  registration: string;
  vin: string | null;
  fuel_type: string | null;
  mileage_km: number;
  notes: string | null;
  archived: boolean;
  created_at: string;
}
export interface Product {
  id: UUID;
  business_id: UUID;
  name: string;
  brand: string | null;
  part_number: string | null;
  oem_reference: string | null;
  description: string | null;
  price_minor: number;
  stock_quantity: number;
  condition?: string;
  status: "draft" | "pending" | "published" | "removed";
  created_at: string;
}
export interface CartItem {
  product: Product;
  quantity: number;
}
export interface QuoteItem {
  id: UUID;
  quotation_id: UUID;
  description: string;
  quantity: number;
  unit_price_minor: number;
}
export interface StatusEvent {
  id: string | number;
  status: string;
  reason: string | null;
  created_at: string;
}
export interface PaymentIntent {
  id: UUID;
  customer_id: UUID;
  kind: "booking" | "order";
  target_id: UUID;
  request_key: UUID;
  amount_minor: number;
  currency: "TZS";
  mode: "development" | "gateway";
  status: PaymentStatus;
  gateway_reference: string | null;
  checkout_url: string | null;
  created_at: string;
}
export interface InboxThread {
  id: UUID;
  name: string;
  updated_at: string;
  preview: string | null;
  unread: number;
}
export interface ServiceRecord {
  id: UUID;
  vehicle_id: UUID;
  title: string;
  notes: string | null;
  cost_minor: number;
  serviced_at: string;
  recorded_parts: string[];
}
export interface MaintenanceSchedule {
  id: UUID;
  vehicle_id: UUID;
  title: string;
  notes: string | null;
  due_at: string;
  due_mileage_km: number | null;
  completed_at: string | null;
}
