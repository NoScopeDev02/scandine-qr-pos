import { useState, useEffect } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";

/**
 * useSubscription — real-time subscription state for the current restaurant.
 *
 * Returns:
 *   plan           — "free" | "pro"
 *   trialExpiresAt — Date | null
 *   subEndDate     — Date | null  (subscription_end_date from Firestore)
 *   hasProAccess   — boolean (plan === "pro" OR now < trial_expires_at)
 *   isTrialActive  — boolean (plan !== "pro" but trial still valid)
 *   statusLabel    — "Pro" | "Active Trial" | "Expired"
 *   daysLeft       — number of days remaining in trial (0 if expired, null if pro)
 *   restaurantData — full raw Firestore doc data
 *   loading        — boolean
 */
export function useSubscription() {
    const { user } = useAuth();
    const [state, setState] = useState({
        plan: "free",
        trialExpiresAt: null,
        subEndDate: null,
        hasPaidAccess: false,
        hasProAccess: false,
        isTrialActive: false,
        isLite: false,
        isPro: false,
        isLocked: false,
        statusLabel: "Expired",
        daysLeft: 0,
        restaurantData: null,
        loading: true,
    });

    useEffect(() => {
        if (!user?.uid) {
            setState(s => ({ ...s, loading: false }));
            return;
        }

        const unsub = onSnapshot(
            doc(db, "restaurants", user.uid),
            (snap) => {
                if (!snap.exists()) {
                    setState(s => ({ ...s, loading: false }));
                    return;
                }

                const data = snap.data();
                const plan = (data.plan || "free").toLowerCase();

                // Parse trial_expires_at
                let trialExpiresAt = null;
                if (data.trial_expires_at) {
                    try {
                        trialExpiresAt = typeof data.trial_expires_at.toDate === "function"
                            ? data.trial_expires_at.toDate()
                            : new Date(data.trial_expires_at);
                    } catch (_) {}
                }

                // Parse subscription_end_date (set by SuperAdmin for paid plans)
                let subEndDate = null;
                if (data.subscription_end_date) {
                    try {
                        subEndDate = typeof data.subscription_end_date.toDate === "function"
                            ? data.subscription_end_date.toDate()
                            : new Date(data.subscription_end_date);
                    } catch (_) {}
                }

                const now = Date.now();
                const trialValid  = trialExpiresAt ? now < trialExpiresAt.getTime() : false;
                const subValid    = subEndDate     ? now < subEndDate.getTime()     : false;

                const isLite = plan === "lite";
                const isPro = plan === "pro";
                const isTrialActive = (plan === "none" || plan === "free" || data.is_trial) && trialValid;
                const isLocked = (plan === "none" || plan === "free") && !trialValid;

                // PAID access = is on pro/lite plan (with valid sub end date OR no end date) OR trial active
                const hasPaidAccess = isLite || isPro || isTrialActive;
                
                // PRO access = is on pro plan OR trial active
                const hasProAccess = isPro || isTrialActive;

                // Status label
                let statusLabel = "Expired";
                if (isPro && (subValid || !subEndDate)) statusLabel = "Pro";
                else if (isLite && (subValid || !subEndDate)) statusLabel = "Lite";
                else if ((isPro || isLite) && !subValid) statusLabel = "Expired";
                else if (isTrialActive) statusLabel = "Active Trial";

                // Days left in trial
                let daysLeft = 0;
                if (isTrialActive && trialExpiresAt) {
                    daysLeft = Math.max(0, Math.ceil((trialExpiresAt.getTime() - now) / 86400000));
                }

                setState({
                    plan,
                    trialExpiresAt,
                    subEndDate,
                    hasPaidAccess,
                    hasProAccess,
                    isTrialActive,
                    isLite,
                    isPro,
                    isLocked,
                    statusLabel,
                    daysLeft,
                    restaurantData: data,
                    loading: false,
                });
            },
            (err) => {
                console.error("useSubscription error:", err);
                setState(s => ({ ...s, loading: false }));
            }
        );

        return () => unsub();
    }, [user?.uid]);

    return state;
}
