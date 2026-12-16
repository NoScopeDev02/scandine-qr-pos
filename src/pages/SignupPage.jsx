import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
    createUserWithEmailAndPassword,
    signInWithPopup,
    GoogleAuthProvider,
    updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ensureTableTokens } from '../utils/restaurantHelpers';
import { QrCode, ArrowRight, Eye, EyeOff, AlertCircle } from 'lucide-react';
import './SignupPage.css';

/* ============================================================
   HELPERS
   ============================================================ */
const googleProvider = new GoogleAuthProvider();

function getPasswordStrength(pw) {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8)                      score++;
    if (/[A-Z]/.test(pw))                    score++;
    if (/[0-9]/.test(pw))                    score++;
    if (/[^A-Za-z0-9]/.test(pw))            score++;
    return score;   // 0-4
}

function strengthLabel(s) {
    if (s <= 1) return 'weak';
    if (s <= 3) return 'medium';
    return 'strong';
}

function mapFirebaseError(code) {
    const map = {
        'auth/email-already-in-use':  'This email is already registered. Try logging in.',
        'auth/invalid-email':         'Please enter a valid email address.',
        'auth/weak-password':         'Password must be at least 6 characters.',
        'auth/popup-closed-by-user':  'Google sign-in was cancelled.',
        'auth/network-request-failed':'Network error. Please check your connection.',
    };
    return map[code] ?? 'Something went wrong. Please try again.';
}

/* Create restaurant document in Firestore after signup */
async function createRestaurantDoc(uid, displayName, restaurantName, email) {
    const defaultTablesCount = 10;
    await setDoc(doc(db, 'restaurants', uid), {
        uid,
        owner_uid:      uid,
        ownerName:      displayName || '',
        name:           restaurantName || '',
        restaurantName: restaurantName || '',
        email:          email || '',
        planStatus:     'Free Trial',
        slug:           '',          // filled in setup wizard
        restaurant_slug:'',          // filled in setup wizard
        total_tables:   defaultTablesCount,
        tables:         ensureTableTokens({}, defaultTablesCount),
        allow_legacy_table_urls: false,
        table_security_mode: 'pin',
        is_accepting_orders: true,
        createdAt:      serverTimestamp(),
        plan:           'none',
        trial_expires_at: Timestamp.fromDate(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)),
        is_trial:       true,
        settings:       { taxRate: 0, serviceCharge: 0 },
    });
}

/* Google logo SVG */
function GoogleLogo() {
    return (
        <svg className="su-google-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
    );
}

/* ============================================================
   SPRING
   ============================================================ */
const SPRING = { type: 'spring', stiffness: 70, damping: 17 };

/* ============================================================
   SIGNUP PAGE
   ============================================================ */
export default function SignupPage() {
    const navigate = useNavigate();

    /* form state */
    const [fullName,       setFullName]       = useState('');
    const [restaurantName, setRestaurantName] = useState('');
    const [email,          setEmail]          = useState('');
    const [password,       setPassword]       = useState('');
    const [showPw,         setShowPw]         = useState(false);

    /* ui state */
    const [loading,  setLoading]  = useState(false);
    const [gLoading, setGLoading] = useState(false);
    const [error,    setError]    = useState('');

    const strength      = getPasswordStrength(password);
    const strengthClass = strengthLabel(strength);

    /* ---- Email / Password Signup ---- */
    const handleSignup = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            /* update display name */
            await updateProfile(cred.user, { displayName: fullName });
            /* create Firestore restaurant doc */
            await createRestaurantDoc(cred.user.uid, fullName, restaurantName, email);
            navigate('/setup-wizard');
        } catch (err) {
            setError(mapFirebaseError(err.code));
        } finally {
            setLoading(false);
        }
    };

    /* ---- Google Signup ---- */
    const handleGoogle = async () => {
        setError('');
        setGLoading(true);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            const { user } = result;
            const docRef = doc(db, 'restaurants', user.uid);
            const existingSnap = await getDoc(docRef);
            if (!existingSnap.exists()) {
                await createRestaurantDoc(user.uid, user.displayName || '', '', user.email || '');
            }
            navigate('/setup-wizard');
        } catch (err) {
            setError(mapFirebaseError(err.code));
        } finally {
            setGLoading(false);
        }
    };

    const isLoading = loading || gLoading;

    return (
        <div className="su-root">
            <div className="su-orb-1" />
            <div className="su-orb-2" />

            {/* Nav */}
            <nav className="su-nav">
                <Link to="/" className="su-nav-logo">
                    <div className="su-nav-logo-icon">
                        <QrCode size={15} color="#f8f8f8" strokeWidth={1.4} />
                    </div>
                    <span className="su-nav-logo-text">ScanDine</span>
                </Link>
                <Link to="/login" className="su-nav-login">
                    Already have an account? <span>Log in</span>
                </Link>
            </nav>

            {/* Card */}
            <main className="su-main">
                <Motion.div
                    className="su-card"
                    initial={{ opacity: 0, y: 28, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0,  scale: 1 }}
                    transition={{ ...SPRING, delay: 0.05 }}
                >
                    {/* Header */}
                    <div className="su-card-header">
                        <div className="su-card-icon">
                            <QrCode size={22} color="#7EE8A2" strokeWidth={1.4} />
                        </div>
                        <h1 className="su-card-title">Create your account</h1>
                        <p className="su-card-sub">
                            Get your restaurant live in under 2 minutes.
                            Free Trial, no credit card required.
                        </p>
                    </div>

                    {/* Error */}
                    <AnimatePresence>
                        {error && (
                            <Motion.div
                                className="su-alert error"
                                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                                animate={{ opacity: 1, height: 'auto', marginBottom: 14 }}
                                exit={{   opacity: 0, height: 0, marginBottom: 0 }}
                                transition={{ duration: 0.22 }}
                            >
                                <AlertCircle size={15} className="su-alert-icon" />
                                {error}
                            </Motion.div>
                        )}
                    </AnimatePresence>

                    {/* Google */}
                    <button
                        type="button"
                        className="su-google-btn"
                        onClick={handleGoogle}
                        disabled={isLoading}
                    >
                        {gLoading ? (
                            <div className="su-spinner" />
                        ) : (
                            <>
                                <GoogleLogo />
                                Continue with Google
                            </>
                        )}
                    </button>

                    {/* Divider */}
                    <div className="su-divider">
                        <div className="su-divider-line" />
                        <span className="su-divider-text">or sign up with email</span>
                        <div className="su-divider-line" />
                    </div>

                    {/* Form */}
                    <form className="su-form" onSubmit={handleSignup}>
                        {/* Full Name */}
                        <div className="su-field">
                            <label className="su-label" htmlFor="su-name">Full Name</label>
                            <input
                                id="su-name" type="text" required
                                className="su-input"
                                placeholder="Ravi Sharma"
                                value={fullName}
                                onChange={e => setFullName(e.target.value)}
                                disabled={isLoading}
                                autoComplete="name"
                            />
                        </div>

                        {/* Restaurant Name */}
                        <div className="su-field">
                            <label className="su-label" htmlFor="su-rname">Restaurant Name</label>
                            <input
                                id="su-rname" type="text" required
                                className="su-input"
                                placeholder="The Streeters Café"
                                value={restaurantName}
                                onChange={e => setRestaurantName(e.target.value)}
                                disabled={isLoading}
                                autoComplete="organization"
                            />
                        </div>

                        {/* Email */}
                        <div className="su-field">
                            <label className="su-label" htmlFor="su-email">Email Address</label>
                            <input
                                id="su-email" type="email" required
                                className="su-input"
                                placeholder="ravi@thestreetcafe.in"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                disabled={isLoading}
                                autoComplete="email"
                            />
                        </div>

                        {/* Password */}
                        <div className="su-field">
                            <label className="su-label" htmlFor="su-pw">Password</label>
                            <div className="su-pw-wrap">
                                <input
                                    id="su-pw"
                                    type={showPw ? 'text' : 'password'}
                                    required minLength={6}
                                    className={`su-input ${password ? 'has-value' : ''}`}
                                    placeholder="Min. 6 characters"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    disabled={isLoading}
                                    autoComplete="new-password"
                                />
                                <button
                                    type="button"
                                    className="su-pw-toggle"
                                    onClick={() => setShowPw(v => !v)}
                                    tabIndex={-1}
                                >
                                    {showPw
                                        ? <EyeOff size={15} strokeWidth={1.5} />
                                        : <Eye    size={15} strokeWidth={1.5} />}
                                </button>
                            </div>

                            {/* Strength bars */}
                            {password && (
                                <Motion.div
                                    className="su-strength"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    {[1, 2, 3, 4].map(i => (
                                        <div
                                            key={i}
                                            className={`su-strength-bar ${i <= strength ? strengthClass : ''}`}
                                        />
                                    ))}
                                </Motion.div>
                            )}
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            className="su-submit"
                            disabled={isLoading}
                        >
                            {loading ? (
                                <div className="su-spinner" />
                            ) : (
                                <>
                                    Create Account <ArrowRight size={15} strokeWidth={2.2} />
                                </>
                            )}
                        </button>
                    </form>

                    {/* Footer */}
                    <p className="su-footer-note">
                        By signing up, you agree to our{' '}
                        <a href="#">Terms of Service</a> and{' '}
                        <a href="#">Privacy Policy</a>.
                    </p>
                </Motion.div>
            </main>
        </div>
    );
}
