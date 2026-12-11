// Typer svarende til OpenAPI-kontrakten (backend/openapi.yaml).
export type Role = 'guest' | 'staff' | 'admin';
/** Pristype: internal = medarbejderpris, external = gæstepris for gæster, som en medarbejder tager med. */
export type GuestType = 'internal' | 'external';
export type PaymentMethod = 'card' | 'apple_pay' | 'mobilepay';
export type PaymentStatus = 'pending' | 'confirmed' | 'failed';

export type User = {
  id: string;
  email: string;
  name: string;
  role: Role;
  defaultHubId: string | null;
};
export type AuthResult = { token: string; user: User };

export type Outlet = { id: string; hubId: string; hubCode: string; name: string; active: boolean };
export type Hub = { id: string; code: string; name: string; active: boolean; outlets: Outlet[] };

export type ProductWithPrice = { id: string; kind: 'lunch' | 'takeaway'; name: string; description?: string; priceOre: number };
export type Price = { id: string; productId: string; guestType: GuestType; amountOre: number; validFrom: string; validTo: string | null };
export type LunchMenuItem = ProductWithPrice & { guestPriceOre: number | null };
export type LunchMenu = {
  outlet: Outlet;
  todaysMenu: { title: string; description: string } | null;
  maxGuests: number;
  items: LunchMenuItem[];
};
export type MenuDay = { date: string; weekday: string; title: string; description: string };
export type MenuWeek = { weekStart: string; weekEnd: string; fetchedAt: string | null; unavailable: boolean; days: MenuDay[] };
export type ProductAdmin = ProductWithPrice & { active: boolean; prices: Price[] };
export type Lessee = { id: string; name: string; active: boolean; domains: string[] };

export type PurchaseStarted = { purchaseId: string; paymentId: string; checkoutUrl: string; amountOre: number };
export type Purchase = {
  purchaseId: string;
  serviceDate: string;
  hub: string;
  outlet: string;
  productName: string;
  amountOre: number;
  guestCount: number;
  guestUnitPriceOre: number | null;
  method: PaymentMethod;
  methodSimulated: boolean;
  status: PaymentStatus;
  failureReason: string | null;
  isTest: true;
  createdAt: string;
  confirmedAt: string | null;
  canShowReceipt: boolean;
  checkoutUrl: string | null;
};
export type Theme = { date: string; colors: string[]; symbol: string; patternSeed: number };
export type Receipt = {
  purchaseId: string;
  isTest: true;
  label: string;
  serviceDate: string;
  hub: string;
  outlet: string;
  productName: string;
  guestCount: number;
  validAllDay: true;
  paidAt: string;
  theme: Theme;
};

export type OrderStatus = 'pending_payment' | 'paid' | 'ready' | 'handed_out' | 'not_collected' | 'failed';
export type TakeawayOutlet = { outletId: string; name: string; hubCode: string; isDefaultHub: boolean };
export type MenuItem = { productId: string; name: string; description?: string; priceOre: number };
export type OrderLine = { productId: string; name: string; quantity: number; unitPriceOre: number; lineTotalOre: number };
export type Order = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  hub: string;
  outlet: string;
  pickupAt: string;
  totalOre: number;
  paymentMethod: PaymentMethod;
  methodSimulated: boolean;
  isTest: boolean;
  checkoutUrl: string | null;
  failureReason: string | null;
  lines: OrderLine[];
  createdAt: string;
  theme?: Theme;
};
export type StaffOrder = Order & { guestName: string };
export type ProductCount = { productId: string; name: string; quantity: number };
export type Production = { totals: ProductCount[]; bySlot: { pickupAt: string; items: ProductCount[] }[] };
export type TakeawaySettings = {
  weekdays: number[];
  windowStart: string;
  windowEnd: string;
  slotMinutes: number;
  orderCutoff: string;
  horizonDays: number;
};
export type TakeawayAdminOutlet = {
  outletId: string;
  name: string;
  hubCode: string;
  productIds: string[];
  settings: TakeawaySettings | null;
};
