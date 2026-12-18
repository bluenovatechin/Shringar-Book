export const EXPENSE_CATEGORIES = {
  TRAVEL: { key: "TRAVEL", label: "Travel" },
  PRODUCTS_COSMETICS: { key: "PRODUCTS_COSMETICS", label: "Products & Cosmetics" },
  STAFF_HELPER: { key: "STAFF_HELPER", label: "Staff / Helper Payment" },
  HOTEL_ACCOMMODATION: { key: "HOTEL_ACCOMMODATION", label: "Hotel / Accommodation" },
  OTHER: { key: "OTHER", label: "Other Expenses" },
} as const;

export type ExpenseCategoryKey = keyof typeof EXPENSE_CATEGORIES;

export const EXPENSE_CATEGORY_LIST = Object.values(EXPENSE_CATEGORIES);
