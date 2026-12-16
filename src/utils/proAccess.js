export function checkProAccess(data) {
    if (!data) return false;
    
    // Explicit Pro Plan
    if (String(data.plan).toLowerCase() === "pro") return true;

    // Check modern trial expiration date
    if (data.trial_expires_at) {
        try {
            const expiresAt = typeof data.trial_expires_at.toDate === 'function' 
                ? data.trial_expires_at.toDate() 
                : new Date(typeof data.trial_expires_at === 'number' && data.trial_expires_at.toString().length === 10 ? data.trial_expires_at * 1000 : data.trial_expires_at);
            
            if (Date.now() < expiresAt.getTime()) return true;
        } catch (e) {
            console.warn("Error parsing trial_expires_at:", e);
        }
    }

    // Support legacy 14-day calculation from trial_started_at
    if (data.trial_started_at) {
        try {
            const startedAt = typeof data.trial_started_at.toDate === 'function' 
                ? data.trial_started_at.toDate() 
                : new Date(typeof data.trial_started_at === 'number' && data.trial_started_at.toString().length === 10 ? data.trial_started_at * 1000 : data.trial_started_at);
            if (Date.now() < startedAt.getTime() + (7 * 24 * 60 * 60 * 1000)) return true;
        } catch (e) {
            console.warn("Error parsing legacy trial_started_at:", e);
        }
    }

    return false;
}
