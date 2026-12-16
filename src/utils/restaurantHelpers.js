import { collection, getDocs, query, where } from "firebase/firestore";

/**
 * Resolve display name across legacy and canonical restaurant document schemas.
 */
export function getRestaurantDisplayName(data, fallback = "Restaurant") {
    return (
        data?.name ||
        data?.restaurantName ||
        data?.restaurant_name ||
        data?.hotelName ||
        fallback
    );
}

/**
 * Resolve slug across legacy (`restaurant_slug`) and canonical (`slug`) fields.
 */
export function getRestaurantSlug(data) {
    return data?.slug || data?.restaurant_slug || "";
}

/**
 * Query a restaurant document by slug, checking canonical `slug` first and
 * falling back to `restaurant_slug` for accounts created via Signup/SetupWizard.
 */
export async function findRestaurantBySlug(db, slugValue) {
    if (!slugValue) return null;

    const canonicalQuery = query(
        collection(db, "restaurants"),
        where("slug", "==", slugValue)
    );
    const canonicalSnap = await getDocs(canonicalQuery);
    if (!canonicalSnap.empty) {
        const docSnap = canonicalSnap.docs[0];
        return { id: docSnap.id, data: docSnap.data(), ref: docSnap.ref };
    }

    const legacyQuery = query(
        collection(db, "restaurants"),
        where("restaurant_slug", "==", slugValue)
    );
    const legacySnap = await getDocs(legacyQuery);
    if (!legacySnap.empty) {
        const docSnap = legacySnap.docs[0];
        return { id: docSnap.id, data: docSnap.data(), ref: docSnap.ref };
    }

    return null;
}

/**
 * Read table identifier uniformly across `tableId` and `table_number`.
 */
export function getOrderTableId(record) {
    const val = record?.tableId ?? record?.table_number;
    return val !== undefined && val !== null ? String(val) : "";
}

/**
 * Read GST and service charge percentages across both canonical and settings.* schemas.
 */
export function getRestaurantTaxRates(data) {
    const gstEnabled = data?.gst_enabled !== undefined ? data.gst_enabled : true;
    const rawGst = data?.gst_percent ?? data?.settings?.taxRate ?? 0;
    const rawService =
        data?.service_charge_percent ??
        data?.service_charge ??
        data?.settings?.serviceCharge ??
        0;

    return {
        gst_percent: gstEnabled ? parseFloat(rawGst) || 0 : 0,
        service_charge_percent: parseFloat(rawService) || 0,
    };
}

/**
 * Generate a cryptographically random opaque table QR token (e.g. `tbl_a1b2c3d4e5f6`).
 */
export function generateTableToken() {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) {
            bytes[i] = Math.floor(Math.random() * 256);
        }
    }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `tbl_${hex}`;
}

/**
 * Generate a random 4-digit table session PIN (1000-9999).
 */
export function generateSessionPin() {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        return String(1000 + (arr[0] % 9000));
    }
    return String(Math.floor(1000 + Math.random() * 9000));
}

export function getTableSecurityMode(data) {
    const mode = data?.table_security_mode;
    if (mode === "open" || mode === "unlock_only" || mode === "pin") return mode;
    return "pin";
}

export function isStoreAcceptingOrders(data) {
    return data?.is_accepting_orders !== false;
}

/**
 * Build standard UPI payment deep-link + app-specific intent URLs for solo mobile diners.
 */
export function buildUpiLinks(upiId, payeeName, amount, note = "") {
    if (!upiId) return null;
    const params = new URLSearchParams({
        pa: String(upiId).trim(),
        pn: String(payeeName || "ScanDine").trim(),
        am: Number(amount || 0).toFixed(2),
        cu: "INR",
    });
    if (note) params.set("tn", note);
    const queryStr = params.toString();
    return {
        upiUrl: `upi://pay?${queryStr}`,
        gpayUrl: `tez://upi/pay?${queryStr}`,
        phonepeUrl: `phonepe://pay?${queryStr}`,
        paytmUrl: `paytmmp://pay?${queryStr}`,
    };
}

/**
 * Ensure tables 1..totalTables each have `{ number, token, is_open, last_cleared_at }`
 * while preserving existing tokens, open state, and clearance timestamps.
 */
export function ensureTableTokens(existingTables = {}, totalTables = 0) {
    const count = Math.max(0, parseInt(totalTables, 10) || 0);
    const result = {};

    for (let i = 1; i <= count; i++) {
        const key = String(i);
        const existing = existingTables?.[key] || {};
        result[key] = {
            ...existing,
            number: i,
            token: existing.token || generateTableToken(),
            is_open: existing.is_open === true,
            last_cleared_at: existing.last_cleared_at ?? null,
        };
    }

    return result;
}

/**
 * Resolve `:table_number` URL param against opaque table tokens on `restaurantData.tables`.
 * Numeric table URLs are only permitted when `allow_legacy_table_urls === true`.
 */
export function resolveTableFromParam(restaurantData, tableParam) {
    if (!restaurantData || !tableParam) return null;

    const paramStr = String(tableParam).trim();
    const tables = restaurantData.tables || {};

    for (const [key, entry] of Object.entries(tables)) {
        if (entry && typeof entry === "object" && entry.token && String(entry.token) === paramStr) {
            return {
                tableNumber: String(entry.number ?? key),
                tableToken: String(entry.token),
                isOpen: entry.is_open === true,
                lastClearedAt: entry.last_cleared_at?.toMillis?.() || 0,
            };
        }
    }

    if (restaurantData.allow_legacy_table_urls === true && /^\d+$/.test(paramStr)) {
        const num = parseInt(paramStr, 10);
        const maxTables = parseInt(restaurantData.total_tables ?? restaurantData.totalTables ?? 0, 10);
        if (num >= 1 && (maxTables <= 0 || num <= maxTables)) {
            const entry = tables[String(num)];
            return {
                tableNumber: String(num),
                tableToken: entry?.token ? String(entry.token) : null,
                isOpen: entry?.is_open === true,
                lastClearedAt: entry?.last_cleared_at?.toMillis?.() || 0,
            };
        }
    }

    return null;
}
