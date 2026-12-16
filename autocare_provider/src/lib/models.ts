export type Booking = {
  id: string;
  business_id: string;
  customer_id: string;
  status: string;
  requested_at: string;
  service_id: string;
  note: string;
  agreed_minor: number | null;
};
export type Service = {
  id: string;
  name: string;
  description: string;
  base_price_minor: number;
  duration_minutes: number;
  category_id: string | null;
  service_area: string;
  active: boolean;
};
export type Product = {
  id: string;
  name: string;
  brand: string;
  part_number: string;
  oem_reference: string;
  description: string;
  price_minor: number;
  stock_quantity: number;
  condition: string;
  low_stock_at: number;
  status: string;
};
export type QuoteRequest = {
  id: string;
  customer_id: string;
  note: string;
  created_at: string;
};
export type Quote = {
  id: string;
  request_id: string;
  status: string;
  total_minor: number;
  valid_until: string;
  note: string;
};
export type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
export type Thread = { id: string; customer_id: string; updated_at: string };
export type Order = {
  id: string;
  status: string;
  payment_status: string;
  own_total_minor: number;
  customer_name: string;
  delivery_method: string;
  delivery_address: string;
};
export type Staff = {
  id: string;
  name: string;
  role: string;
  available: boolean;
  permissions: string[];
};
export type Summary = {
  bookings: number;
  completed_bookings: number;
  active_services: number;
  products: number;
  gross: number | null;
  fees: number | null;
  net: number | null;
  pending_payouts: number | null;
  paid_payouts: number | null;
  refunds: number | null;
  rating: number | null;
  unread: number;
  top_services: { name: string; jobs: number }[];
};
