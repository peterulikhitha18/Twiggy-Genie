export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export const OFFICIAL_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export const DIET_OPTIONS: {
  value: DietType;
  label: string;
  description: string;
}[] = [
  { value: "veg", label: "Vegetarian", description: "Plant-based & dairy only" },
  { value: "jain", label: "Jain", description: "Strict jain_friendly dishes only" },
  { value: "eggetarian", label: "Eggetarian", description: "Vegetarian plus egg dishes" },
  { value: "nonveg", label: "Non-Veg", description: "All dishes including meat & seafood" },
];

export const COMMON_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;

export interface UserProfile {
  user_id: string;
  email: string | null;
  full_name: string | null;
  diet: DietType;
  allergens: string[];
  city: string;
  budget_paise: number | null;
  budget_inr: number | null;
  is_eval_user: boolean;
  created_at: string;
}

export interface AuthResponse {
  user_id: string;
  token: string;
  profile: UserProfile;
}

export interface SignupPayload {
  email: string;
  password: string;
  full_name?: string;
  diet: DietType;
  allergens: string[];
  city: string;
  budget_inr?: number | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface UserProfileUpdatePayload {
  full_name?: string;
  diet?: DietType;
  allergens?: string[];
  city?: string;
  budget_inr?: number | null;
}

export interface DeliveryAddress {
  address_id: string;
  user_id: string;
  label: string;
  address_line: string;
  city: string;
  pincode: string | null;
  lat: number;
  lng: number;
  is_default: boolean;
  created_at: string;
}

export interface AddressCreatePayload {
  label: string;
  address_line: string;
  city: string;
  pincode?: string;
  lat: number;
  lng: number;
  is_default: boolean;
}

export interface AddressUpdatePayload {
  label?: string;
  address_line?: string;
  city?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
  is_default?: boolean;
}

export type SafetyStatus = "PASS" | "WARN" | "BLOCK";

export interface RestaurantOut {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  orderable: boolean;
  price_band: number;
  estimated_eta_minutes: number;
  distance_km: number;
}

export interface RestaurantSearchResponse {
  restaurants: RestaurantOut[];
  total_matches: number;
}

export interface DishOut {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergen_data_verified: boolean;
  price_paise: number;
  price_inr: number;
  prep_minutes: number;
  rating: number;
  is_available: boolean;
  diet_compatible: boolean;
  safety_status: SafetyStatus;
  safety_reason: string | null;
  is_safe_for_user: boolean;
}

export interface RestaurantMenuResponse {
  restaurant: RestaurantOut;
  dishes: DishOut[];
  total_dishes: number;
}

export interface OrderItemOut {
  order_item_id: string;
  dish_id: string;
  dish_name_snapshot: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
}

export interface OrderStatusHistoryOut {
  history_id: string;
  status: string;
  source: string;
  note: string | null;
  changed_at: string;
}

export interface OrderOut {
  order_id: string;
  user_id: string;
  confirmation_id: string;
  idempotency_key: string;
  restaurant_id: string;
  status: string;
  cancellable: boolean;
  delivery_address_snapshot: Record<string, unknown>;
  price_breakdown: Record<string, unknown>;
  grand_total_paise: number;
  grand_total_inr: number;
  estimated_eta_minutes: number;
  items: OrderItemOut[];
  status_history: OrderStatusHistoryOut[];
  placed_at: string;
  updated_at: string;
}

export interface CartItemOut {
  cart_item_id: string;
  dish_id: string;
  name: string;
  quantity: number;
  unit_price_paise: number;
  unit_price_inr: number;
  line_total_paise: number;
  line_total_inr: number;
}

export interface CartOut {
  cart_id: string;
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  version: number;
  items: CartItemOut[];
  item_subtotal_paise: number;
  item_subtotal_inr: number;
}

export interface PriceBreakdownOut {
  item_subtotal_paise: number;
  delivery_fee_paise: number;
  taxes_paise: number;
  grand_total_paise: number;
  grand_total_inr: number;
}

export interface SafetyCheckOut {
  status: SafetyStatus;
  warnings: string[];
}

export interface BudgetCheckOut {
  passed: boolean;
  budget_paise: number | null;
  delta_paise: number | null;
}

export interface OrderPreviewOut {
  confirmation_id: string;
  restaurant_id: string;
  restaurant_name: string;
  delivery_address_id: string;
  delivery_address_snapshot: Record<string, unknown>;
  items: CartItemOut[];
  price_breakdown: PriceBreakdownOut;
  estimated_eta_minutes: number;
  safety_check: SafetyCheckOut;
  budget_check: BudgetCheckOut;
  requires_high_value_reconfirmation: boolean;
  high_value_reconfirmed: boolean;
  status: string;
  expires_at: string;
}

export interface HighValueConfirmOut {
  confirmation_id: string;
  high_value_reconfirmed: boolean;
  grand_total_paise: number;
}
