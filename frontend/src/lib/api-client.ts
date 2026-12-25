import type {
  AddressCreatePayload,
  AddressUpdatePayload,
  AuthResponse,
  CartOut,
  DeliveryAddress,
  DietType,
  HighValueConfirmOut,
  LoginPayload,
  OrderOut,
  OrderPreviewOut,
  RestaurantMenuResponse,
  RestaurantSearchResponse,
  SignupPayload,
  UserProfile,
  UserProfileUpdatePayload,
} from "./types";

const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

export function getBackendUrl(): string {
  return (
    process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/$/, "") || DEFAULT_BACKEND_URL
  );
}

export class ApiError extends Error {
  statusCode: number;
  errorCode: string;
  details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    errorCode: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const { method = "GET", token, body } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let resp: Response;
  try {
    resp = await fetch(`${getBackendUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the Twiggy Commerce Backend. Please check that the server is running."
    );
  }

  if (!resp.ok) {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await resp.json()) as Record<string, unknown>;
    } catch {
      // ignore non-JSON error bodies
    }
    const detail =
      typeof parsed.detail === "string"
        ? parsed.detail
        : typeof parsed.message === "string"
          ? parsed.message
          : `Request failed with status ${resp.status}`;
    const errorCode =
      typeof parsed.error_code === "string" ? parsed.error_code : "API_ERROR";
    throw new ApiError(
      resp.status,
      errorCode,
      detail,
      typeof parsed.details === "object" && parsed.details !== null
        ? (parsed.details as Record<string, unknown>)
        : undefined
    );
  }

  if (resp.status === 204) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}

export const apiClient = {
  checkHealth: () => requestJson<{ status: string }>("/health"),

  signup: (payload: SignupPayload) =>
    requestJson<AuthResponse>("/api/v1/auth/signup", {
      method: "POST",
      body: payload,
    }),

  login: (payload: LoginPayload) =>
    requestJson<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      body: payload,
    }),

  getProfile: (token: string) =>
    requestJson<UserProfile>("/api/v1/users/me", { token }),

  updateProfile: (token: string, payload: UserProfileUpdatePayload) =>
    requestJson<UserProfile>("/api/v1/users/me", {
      method: "PATCH",
      token,
      body: payload,
    }),

  listAddresses: (token: string) =>
    requestJson<DeliveryAddress[]>("/api/v1/addresses", { token }),

  createAddress: (token: string, payload: AddressCreatePayload) =>
    requestJson<DeliveryAddress>("/api/v1/addresses", {
      method: "POST",
      token,
      body: payload,
    }),

  updateAddress: (
    token: string,
    addressId: string,
    payload: AddressUpdatePayload
  ) =>
    requestJson<DeliveryAddress>(`/api/v1/addresses/${addressId}`, {
      method: "PATCH",
      token,
      body: payload,
    }),

  deleteAddress: (token: string, addressId: string) =>
    requestJson<void>(`/api/v1/addresses/${addressId}`, {
      method: "DELETE",
      token,
    }),

  searchRestaurants: (
    token: string | null,
    params: {
      city?: string;
      query?: string;
      cuisine?: string;
      diet?: DietType;
      price_band?: number;
      min_rating?: number;
      max_eta_minutes?: number;
      only_open?: boolean;
      limit?: number;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        qs.set(k, String(v));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<RestaurantSearchResponse>(
      `/api/v1/restaurants${suffix}`,
      { token }
    );
  },

  getRestaurantMenu: (
    token: string | null,
    restaurantId: string,
    params: {
      diet?: DietType;
      exclude_allergens?: string[];
      max_price_inr?: number;
      max_spice_level?: number;
      safe_only?: boolean;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.diet) qs.set("diet", params.diet);
    if (params.max_price_inr !== undefined)
      qs.set("max_price_inr", String(params.max_price_inr));
    if (params.max_spice_level !== undefined)
      qs.set("max_spice_level", String(params.max_spice_level));
    if (params.safe_only !== undefined)
      qs.set("safe_only", String(params.safe_only));
    if (params.exclude_allergens) {
      for (const a of params.exclude_allergens) {
        qs.append("exclude_allergens", a);
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<RestaurantMenuResponse>(
      `/api/v1/restaurants/${encodeURIComponent(restaurantId)}/menu${suffix}`,
      { token }
    );
  },

  listOrders: (token: string) =>
    requestJson<OrderOut[]>("/api/v1/orders", { token }),

  getOrder: (token: string, orderId: string) =>
    requestJson<OrderOut>(`/api/v1/orders/${encodeURIComponent(orderId)}`, {
      token,
    }),

  cancelOrder: (token: string, orderId: string, reason: string) =>
    requestJson<OrderOut>(
      `/api/v1/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: "POST",
        token,
        body: { reason },
      }
    ),

  getCart: (token: string) => requestJson<CartOut>("/api/v1/cart", { token }),

  addToCart: (
    token: string,
    payload: {
      restaurant_id: string;
      dish_id: string;
      quantity: number;
      replace_cart?: boolean;
    }
  ) =>
    requestJson<CartOut>("/api/v1/cart/items", {
      method: "POST",
      token,
      body: {
        restaurant_id: payload.restaurant_id,
        dish_id: payload.dish_id,
        quantity: payload.quantity,
        replace_cart: payload.replace_cart ?? false,
      },
    }),

  updateCartItem: (token: string, cartItemId: string, quantity: number) =>
    requestJson<CartOut>(
      `/api/v1/cart/items/${encodeURIComponent(cartItemId)}`,
      {
        method: "PATCH",
        token,
        body: { quantity },
      }
    ),

  removeCartItem: (token: string, cartItemId: string) =>
    requestJson<CartOut>(
      `/api/v1/cart/items/${encodeURIComponent(cartItemId)}`,
      {
        method: "DELETE",
        token,
      }
    ),

  clearCart: (token: string) =>
    requestJson<CartOut>("/api/v1/cart", {
      method: "DELETE",
      token,
    }),

  previewOrder: (token: string, deliveryAddressId?: string | null) =>
    requestJson<OrderPreviewOut>("/api/v1/orders/preview", {
      method: "POST",
      token,
      body: deliveryAddressId
        ? { delivery_address_id: deliveryAddressId }
        : {},
    }),

  confirmHighValuePreview: (
    token: string,
    confirmationId: string,
    confirmedGrandTotalPaise: number
  ) =>
    requestJson<HighValueConfirmOut>(
      `/api/v1/orders/preview/${encodeURIComponent(confirmationId)}/confirm-high-value`,
      {
        method: "POST",
        token,
        body: { confirmed_grand_total_paise: confirmedGrandTotalPaise },
      }
    ),

  placeOrder: (
    token: string,
    confirmationId: string,
    idempotencyKey?: string
  ) =>
    requestJson<OrderOut>("/api/v1/orders", {
      method: "POST",
      token,
      body: {
        confirmation_id: confirmationId,
        idempotency_key: idempotencyKey ?? confirmationId,
      },
    }),
};
