import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { doc, getDoc, updateDoc, getDocs, collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { ensureTableTokens, getRestaurantDisplayName } from '../utils/restaurantHelpers';
import { ArrowRight, Check, AlertCircle } from 'lucide-react';
import './SignupPage.css';   // reuse the same stylesheet

/* ============================================================
   HELPERS
   ============================================================ */
function toSlug(str) {
    return str
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}

const SPRING = { type: 'spring', stiffness: 70, damping: 17 };

/* ============================================================
   SETUP WIZARD
   ============================================================ */
export default function SetupWizard() {
    const { user, loading } = useAuth();
    const navigate          = useNavigate();

    const [slug,       setSlug]       = useState('');
    const [checking,   setChecking]   = useState(false);
    const [available,  setAvailable]  = useState(null); // null | true | false
    const [saving,     setSaving]     = useState(false);
    const [error,      setError]      = useState('');

    /* Redirect if not logged in */
    useEffect(() => {
        if (!loading && !user) navigate('/signup');
    }, [user, loading, navigate]);

    /* Auto-derive slug from restaurant name already stored */
    useEffect(() => {
        if (!user) return;
        let active = true;
        getDoc(doc(db, 'restaurants', user.uid))
            .then((snap) => {
                if (!active) return;
                const data = snap.exists() ? snap.data() : {};
                const sourceName = getRestaurantDisplayName(data, user.displayName || '');
                const base = toSlug(sourceName);
                setSlug(base);
            })
            .catch(() => {
                const base = toSlug(user.displayName || '');
                setSlug(base);
            });
        return () => { active = false; };
    }, [user]);

    /* Check availability whenever slug changes (debounced) */
    useEffect(() => {
        const t = slug.trim();
        if (!t || t.length < 3) { setAvailable(null); return; }

        const timer = setTimeout(async () => {
            setChecking(true);
            setAvailable(null);
            try {
                const [snapCanonical, snapLegacy] = await Promise.all([
                    getDocs(query(collection(db, 'restaurants'), where('slug', '==', t))),
                    getDocs(query(collection(db, 'restaurants'), where('restaurant_slug', '==', t))),
                ]);
                const taken = [...snapCanonical.docs, ...snapLegacy.docs].some(d => d.id !== user?.uid);
                setAvailable(!taken);
            } catch {
                setAvailable(null);
            } finally {
                setChecking(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [slug, user]);

    const handleSlugChange = (e) => {
        const raw = toSlug(e.target.value);
        setSlug(raw);
        setError('');
    };

    const handleSave = async () => {
        if (!slug || slug.length < 3) {
            setError('Slug must be at least 3 characters.');
            return;
        }
        if (!available) {
            setError('This slug is taken. Please choose another.');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const docRef = doc(db, 'restaurants', user.uid);
            const snap = await getDoc(docRef);
            const existing = snap.exists() ? snap.data() : {};
            const totalTables = parseInt(existing.total_tables ?? existing.totalTables ?? 10, 10) || 10;
            const displayName = getRestaurantDisplayName(existing, user.displayName || '');

            await updateDoc(docRef, {
                slug: slug,
                restaurant_slug: slug,
                name: existing.name || displayName,
                restaurantName: existing.restaurantName || displayName,
                total_tables: totalTables,
                tables: ensureTableTokens(existing.tables || {}, totalTables),
            });
            navigate('/admin');
        } catch (err) {
            console.error(err);
            setError('Failed to save. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const handleSkip = () => navigate('/admin');

    /* Slug validation rules */
    const rules = [
        { label: 'At least 3 characters',          ok: slug.length >= 3 },
        { label: 'Only letters, numbers, hyphens',  ok: /^[a-z0-9-]*$/.test(slug) && slug.length > 0 },
        { label: 'No starting/ending hyphens',      ok: slug.length > 0 && !slug.startsWith('-') && !slug.endsWith('-') },
    ];
    const allRulesOk = rules.every(r => r.ok);

    if (loading) return null;

    return (
        <div className="sw-root">
            <div className="sw-orb sw-orb-1" />

            <Motion.div
                className="sw-card"
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...SPRING, delay: 0.04 }}
            >
                {/* Step indicator */}
                <div className="sw-step-indicator">
                    <div className="sw-step-dot done" />
                    <div className="sw-step-dot active" />
                    <div className="sw-step-dot" />
                </div>

                {/* Header */}
                <div className="sw-header">
                    <span className="sw-eyebrow">Step 2 of 3</span>
                    <h1 className="sw-title">Claim your restaurant URL</h1>
                    <p className="sw-sub">
                        This is the link you'll share with guests so they can access your menu.
                        Choose something short and memorable.
                    </p>
                </div>

                {/* URL preview */}
                <div className="sw-slug-preview">
                    scandine.app/<strong>{slug || 'your-restaurant'}</strong>/table/1
                </div>

                {/* Input */}
                <div className="su-field" style={{ marginBottom: 16 }}>
                    <label className="su-label" htmlFor="sw-slug">Your URL Slug</label>
                    <div style={{ position: 'relative' }}>
                        <input
                            id="sw-slug"
                            type="text"
                            className="su-input"
                            placeholder="the-streeters-cafe"
                            value={slug}
                            onChange={handleSlugChange}
                            disabled={saving}
                            maxLength={48}
                            style={{ paddingRight: 40 }}
                        />
                        {/* Status icon */}
                        <span style={{
                            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                            fontSize: 13, display: 'flex', alignItems: 'center',
                        }}>
                            {checking && (
                                <div className="su-spinner" style={{ width: 14, height: 14 }} />
                            )}
                            {!checking && available === true && (
                                <Check size={15} color="#7EE8A2" strokeWidth={2} />
                            )}
                            {!checking && available === false && (
                                <AlertCircle size={15} color="#FF5C5C" strokeWidth={2} />
                            )}
                        </span>
                    </div>

                    {/* Availability message */}
                    {!checking && available === true  && <p style={{ fontSize: 12, color: '#7EE8A2', marginTop: 5 }}>✓ Available!</p>}
                    {!checking && available === false && <p style={{ fontSize: 12, color: '#FF8080', marginTop: 5 }}>✗ Already taken — try another.</p>}
                </div>

                {/* Rules */}
                <ul className="sw-rules">
                    {rules.map(r => (
                        <li key={r.label} className={`sw-rule ${r.ok ? 'ok' : ''}`}>
                            <div className="sw-rule-dot" />
                            {r.label}
                        </li>
                    ))}
                </ul>

                {/* Error */}
                {error && (
                    <div className="su-alert error" style={{ marginBottom: 16 }}>
                        <AlertCircle size={14} className="su-alert-icon" />
                        {error}
                    </div>
                )}

                {/* Save button */}
                <button
                    className="sw-submit"
                    onClick={handleSave}
                    disabled={saving || !allRulesOk || available !== true}
                >
                    {saving ? (
                        <div className="su-spinner" />
                    ) : (
                        <>Save & Go to Dashboard <ArrowRight size={15} strokeWidth={2} /></>
                    )}
                </button>

                {/* Skip */}
                <button className="sw-skip" onClick={handleSkip} disabled={saving}>
                    Skip for now — I'll set this up later
                </button>
            </Motion.div>
        </div>
    );
}
