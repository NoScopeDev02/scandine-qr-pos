import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion as Motion, useInView, AnimatePresence, MotionConfig } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import ThemeToggle from '../components/common/ThemeToggle';
import {
    QrCode, ShoppingCart, CreditCard, ArrowRight, CheckCircle2,
    XCircle, Zap, TrendingUp, Users, ChevronRight,
    BarChart3, Clock, Shield, LayoutGrid, Globe,
    BanknoteIcon, Sparkles, MessageCircle, Phone, Mail, Loader2, ChefHat
} from 'lucide-react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import './LandingPage.css';

/* ============================================================
   ANIMATION CONFIG
   ============================================================ */
const SPRING_SMOOTH = { type: 'spring', stiffness: 65, damping: 16, mass: 0.8 };
const TWEEN_SMOOTH = { duration: 0.44, ease: [0.22, 1, 0.36, 1] };

const fadeUp = (delay = 0) => ({
    initial:     { opacity: 0, y: 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport:    { once: true, amount: 0.12 },
    transition:  { ...TWEEN_SMOOTH, delay },
});

const fadeIn = (delay = 0) => ({
    initial:     { opacity: 0 },
    whileInView: { opacity: 1 },
    viewport:    { once: true, amount: 0.12 },
    transition:  { duration: 0.45, ease: 'easeOut', delay },
});

/* ============================================================
   ANIMATED COUNTER
   ============================================================ */
function useCounter(target, duration = 1200) {
    const [count, setCount]   = useState(0);
    const ref                 = useRef(null);
    const inView              = useInView(ref, { once: true, amount: 0.2 });
    const started             = useRef(false);

    useEffect(() => {
        if (target <= 0) return;
        if (inView && !started.current) {
            started.current = true;
            const start = performance.now();
            let lastVal = -1;
            let rafId = 0;
            const tick = (now) => {
                const p = Math.min((now - start) / duration, 1);
                const next = Math.round((1 - Math.pow(1 - p, 3)) * target);
                if (next !== lastVal) {
                    lastVal = next;
                    setCount(next);
                }
                if (p < 1) rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
            return () => cancelAnimationFrame(rafId);
        }
    }, [inView, target, duration]);

    return [ref, count];
}

/* ============================================================
   NAVBAR
   ============================================================ */
function Navbar({ currency, setCurrency }) {
    const [scrolled, setScrolled] = useState(false);
    useEffect(() => {
        const h = () => {
            const next = window.scrollY > 40;
            setScrolled(prev => (prev === next ? prev : next));
        };
        h();
        window.addEventListener('scroll', h, { passive: true });
        return () => window.removeEventListener('scroll', h);
    }, []);

    return (
        <nav className={`ld-nav ${scrolled ? 'ld-nav-scrolled' : ''}`}>
            <a href="#" className="ld-nav-logo">
                <div className="ld-nav-logo-icon">
                    <QrCode size={15} color="#f8f8f8" strokeWidth={1.4} />
                </div>
                <span className="ld-nav-logo-text">ScanDine</span>
            </a>

            <ul className="ld-nav-links">
                <li><a href="#how-it-works">How It Works</a></li>
                <li><a href="#features">Features</a></li>
                <li><a href="#pricing">Pricing</a></li>
                <li><a href="#founder">Mission</a></li>
                <li>
                    <Link to="/login" className="ld-nav-login-link">
                        Login
                    </Link>
                </li>
                <li>
                    <button 
                        onClick={() => setCurrency(currency === 'inr' ? 'usd' : 'inr')}
                        className="font-bold text-gray-500 hover:text-[var(--text)] transition-colors text-sm px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]"
                    >
                        {currency === 'inr' ? '₹ INR' : '$ USD'}
                    </button>
                </li>
                <li><ThemeToggle size="sm" /></li>
                <li><Link to="/signup" className="ld-nav-cta">Get Started Free</Link></li>
            </ul>
        </nav>
    );
}

/* ============================================================
   HERO
   ============================================================ */
function Hero() {
    return (
        <section className="ld-hero">
            {/* Ambient orbs */}
            <div className="ld-orb ld-hero-orb-1" />
            <div className="ld-orb ld-hero-orb-2" />

                <div className="ld-hero-grid">
                {/* Copy */}
                <div>
                    <Motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0 }}
                    >
                        <span className="ld-hero-badge">
                            <span className="ld-hero-badge-dot" />
                            Built for India's Restaurants
                        </span>
                    </Motion.div>

                    <Motion.h1
                        className="ld-hero-headline"
                        initial={{ opacity: 0, y: 28 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0.07 }}
                    >
                        Turn Every Table into a{' '}
                        <span className="ld-gradient-text">Revenue Machine</span>
                    </Motion.h1>

                    <Motion.p
                        className="ld-hero-sub"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0.14 }}
                    >
                        ScanDine replaces paper menus with a stunning digital experience.
                        Guests scan, order, and pay — all from their phone. No friction, 
                        just revenue.
                    </Motion.p>

                    <Motion.div
                        className="ld-hero-actions"
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0.21 }}
                    >
                        <Link to="/signup" className="ld-btn-primary">
                            Start Your 14-Day Free Trial <ArrowRight size={15} strokeWidth={2} />
                        </Link>
                        <Link to="/demo/table/1" className="ld-btn-secondary">
                            Try Live Customer Menu <ChevronRight size={14} strokeWidth={1.5} />
                        </Link>
                    </Motion.div>

                    <Motion.div
                        className="ld-hero-trust"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.6, delay: 0.32 }}
                    >
                        <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'var(--accent-dim)', border: '1px solid rgba(126,232,162,0.25)' }}>
                            <Sparkles size={14} color="#7EE8A2" />
                        </div>
                        <p className="ld-hero-trust-text">
                            <strong>Built for Modern Indian Cafes, QSRs &amp; Cloud Kitchens</strong>
                        </p>
                    </Motion.div>
                </div>

                {/* Visual — floating card */}
                <div className="ld-hero-phone-wrapper">
                    <div className="ld-phone-glow" />

                    {/* Floating annotation tags */}
                    <Motion.div
                        className="ld-hero-floating-tag ld-tag-bottom-left"
                        initial={{ opacity: 0, x: -20, y: 10 }}
                        animate={{ opacity: 1, x: 0, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0.6 }}
                    >
                        <div className="ld-floating-tag-icon green">
                            <TrendingUp size={16} color="#7EE8A2" strokeWidth={1.4} />
                        </div>
                        <div className="ld-floating-tag-text">
                            <strong>+30%</strong>
                            Table turnaround
                        </div>
                    </Motion.div>

                    <Motion.div
                        className="ld-hero-floating-tag ld-tag-top-right"
                        initial={{ opacity: 0, x: 20, y: -10 }}
                        animate={{ opacity: 1, x: 0, y: 0 }}
                        transition={{ ...SPRING_SMOOTH, delay: 0.72 }}
                    >
                        <div className="ld-floating-tag-icon amber">
                            <Zap size={16} color="#F5A623" strokeWidth={1.4} />
                        </div>
                        <div className="ld-floating-tag-text">
                            <strong>Live in 2 min</strong>
                            Zero dev needed
                        </div>
                    </Motion.div>

                    <Motion.div
                        className="ld-hero-visual"
                        initial={{ opacity: 0, y: 36, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ ...TWEEN_SMOOTH, delay: 0.16 }}
                        whileHover={{ y: -6, transition: { duration: 0.3, ease: 'easeOut' } }}
                    >
                        <img
                            src="/hero-card.png"
                            alt="ScanDine digital menu interface showing restaurant ordering"
                            decoding="async"
                            fetchPriority="high"
                        />
                    </Motion.div>
                </div>
            </div>
        </section>
    );
}

/* ============================================================
   PAIN POINT
   ============================================================ */
const badItems = [
    'Stained, illegible paper menus',
    'No real-time price or item updates',
    'Staff overwhelmed taking orders',
    'Wrong orders and missing items',
    'No payment transparency',
    'Zero analytics or insights',
];
const goodItems = [
    'Always up-to-date digital menu',
    'Update prices & items instantly',
    'Guests order themselves — error-free',
    'Smart item suggestions & upselling',
    'Integrated UPI & card payments',
    'Full revenue analytics dashboard',
];

function PainPoint() {
    const ref    = useRef(null);
    const inView = useInView(ref, { once: true, amount: 0.12 });

    return (
        <section className="ld-pain-section" ref={ref}>
            <div className="ld-pain-inner">
                <Motion.div className="ld-pain-header" {...fadeUp(0)}>
                    <span className="ld-section-label">The Problem</span>
                    <h2 className="ld-section-title">
                        Paper Menus Are{' '}
                        <span className="ld-gradient-text">Costing You Revenue</span>
                    </h2>
                    <p className="ld-section-sub" style={{ margin: '0 auto', textAlign: 'center' }}>
                        Every table with a paper menu is a missed opportunity. ScanDine closes the gap.
                    </p>
                </Motion.div>

                <div className="ld-pain-grid">
                    <Motion.div
                        className="ld-pain-card bad"
                        initial={{ opacity: 0, y: 20 }}
                        animate={inView ? { opacity: 1, y: 0 } : {}}
                        transition={{ ...TWEEN_SMOOTH, delay: 0.05 }}
                    >
                        <span className="ld-pain-card-tag bad">
                            <XCircle size={11} strokeWidth={1.5} /> Before ScanDine
                        </span>
                        {badItems.map((item, i) => (
                            <div key={i} className="ld-pain-item">
                                <XCircle size={14} color="var(--red)" strokeWidth={1.4} className="ld-pain-item-icon" />
                                {item}
                            </div>
                        ))}
                    </Motion.div>

                    <Motion.div
                        className="ld-vs-circle"
                        initial={{ opacity: 0, y: 20 }}
                        animate={inView ? { opacity: 1, y: 0 } : {}}
                        transition={{ ...TWEEN_SMOOTH, delay: 0.12 }}
                    >
                        VS
                    </Motion.div>

                    <Motion.div
                        className="ld-pain-card good"
                        initial={{ opacity: 0, y: 20 }}
                        animate={inView ? { opacity: 1, y: 0 } : {}}
                        transition={{ ...TWEEN_SMOOTH, delay: 0.18 }}
                    >
                        <span className="ld-pain-card-tag good">
                            <CheckCircle2 size={11} strokeWidth={1.5} /> With ScanDine
                        </span>
                        {goodItems.map((item, i) => (
                            <div key={i} className="ld-pain-item">
                                <CheckCircle2 size={14} color="var(--green)" strokeWidth={1.4} className="ld-pain-item-icon" />
                                {item}
                            </div>
                        ))}
                    </Motion.div>
                </div>
            </div>
        </section>
    );
}

/* ============================================================
   HOW IT WORKS
   ============================================================ */
const steps = [
    {
        icon: QrCode, step: '01', title: 'Scan',
        description: 'Guests scan the QR code on their table. No app download — the menu opens instantly in their browser.',
        accent: '#7EE8A2',
    },
    {
        icon: ShoppingCart, step: '02', title: 'Order',
        description: 'Browse a beautifully designed digital menu, add items to cart, and place orders directly.',
        accent: '#7EE8A2',
    },
    {
        icon: CreditCard, step: '03', title: 'Pay',
        description: 'Pay with UPI, card, or wallet right from the table. Split bills and leave when ready.',
        accent: '#7EE8A2',
    },
];

function HowItWorks() {
    return (
        <section className="ld-hiw-section" id="how-it-works">
            <div className="ld-hiw-inner">
                <Motion.div className="ld-hiw-header" {...fadeUp(0)}>
                    <span className="ld-section-label">3-Step Success</span>
                    <h2 className="ld-section-title">
                        Scan. Order.{' '}
                        <span className="ld-gradient-text">Pay.</span>
                    </h2>
                    <p className="ld-section-sub" style={{ margin: '0 auto', textAlign: 'center' }}>
                        Three simple steps. Zero learning curve. Complete restaurant transformation.
                    </p>
                </Motion.div>

                <Motion.div
                    className="ld-hiw-grid"
                    initial="hidden" whileInView="visible"
                    viewport={{ once: true, amount: 0.12 }}
                    variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}
                >
                    {steps.map((step) => {
                        const StepIcon = step.icon;
                        return (
                            <Motion.div
                                key={step.step} className="ld-hiw-card"
                                variants={{
                                    hidden: { opacity: 0, y: 20 },
                                    visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH },
                                }}
                            >
                                <span className="ld-hiw-step-num">{step.step}</span>
                                <div className="ld-hiw-icon-wrap">
                                    <StepIcon size={20} color={step.accent} strokeWidth={1.3} />
                                </div>
                                <h3 className="ld-hiw-card-title">{step.title}</h3>
                                <p className="ld-hiw-card-desc">{step.description}</p>
                            </Motion.div>
                        );
                    })}
                </Motion.div>
            </div>
        </section>
    );
}

/* ============================================================
   BENTO GRID
   ============================================================ */
function BentoFeatures() {
    return (
        <section className="ld-bento-section" id="features">
            <div className="ld-bento-inner">
                <Motion.div className="ld-bento-header" {...fadeUp(0)}>
                    <span className="ld-section-label">Platform Features</span>
                    <h2 className="ld-section-title">
                        Everything you need,{' '}
                        <span className="ld-gradient-text">nothing you don't</span>
                    </h2>
                </Motion.div>

                <Motion.div
                    className="ld-bento-grid"
                    initial="hidden" whileInView="visible"
                    viewport={{ once: true, amount: 0.12 }}
                    variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.05 } } }}
                >
                    {/* Block 1: QR — wide tall */}
                    <Motion.div
                        className="bento-block bento-block--wide bento-block--tall featured"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><QrCode size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-tag accent">Core</span>
                        <div className="bento-big-stat accent">QR</div>
                        <h3 className="bento-title">Instant Table Ordering</h3>
                        <p className="bento-desc">Guests scan once and get your full menu in their browser. No app installs. No friction. Works on any smartphone.</p>
                        <div className="bento-pill-list">
                            {['No App Needed', 'Any Browser', 'Instant Load', 'Table-Linked'].map(p => (
                                <span key={p} className="bento-pill">{p}</span>
                            ))}
                        </div>
                    </Motion.div>

                    {/* Block 2: GST & AI Sales Analytics */}
                    <Motion.div
                        className="bento-block bento-block--narrow bento-block--tall"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><BarChart3 size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-label">Analytics &amp; Billing</span>
                        <div className="bento-big-stat">GST</div>
                        <h3 className="bento-title">GST &amp; AI Sales Analytics</h3>
                        <p className="bento-desc">Automated GST invoicing + AI insights on best-selling items.</p>
                        <div className="bento-pill-list">
                            {['CGST + SGST', 'Top Dishes', 'Gemini Insights'].map(p => (
                                <span key={p} className="bento-pill">{p}</span>
                            ))}
                        </div>
                    </Motion.div>

                    {/* Block 3: Live Kitchen Kanban Board */}
                    <Motion.div
                        className="bento-block bento-block--third"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><ChefHat size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-label">Kitchen Sync</span>
                        <h3 className="bento-title">Live Kitchen Kanban Board</h3>
                        <p className="bento-desc">Real-time order tracking: Accepted → Preparing → Ready.</p>
                    </Motion.div>

                    {/* Block 4: AI Menu Concierge */}
                    <Motion.div
                        className="bento-block bento-block--third"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><Sparkles size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-tag green">AI Powered</span>
                        <h3 className="bento-title">AI Menu Concierge</h3>
                        <p className="bento-desc">24/7 smart menu assistant that recommends dishes when waiters are busy.</p>
                    </Motion.div>

                    {/* Block 5: Split & UPI Payments */}
                    <Motion.div
                        className="bento-block bento-block--third"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><BanknoteIcon size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-tag green">Payments</span>
                        <h3 className="bento-title">Split &amp; UPI Payments</h3>
                        <p className="bento-desc">Pay via UPI app, cash, or split bill directly from the table.</p>
                    </Motion.div>

                    {/* Block 6: Setup & Scale */}
                    <Motion.div
                        className="bento-block bento-block--half"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><LayoutGrid size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-label">Scale</span>
                        <h3 className="bento-title">Live in 2 Minutes · Unlimited Tables</h3>
                        <p className="bento-desc">No hardware required. Sign up, upload your menu, print table QR codes, and manage every outlet from one dashboard.</p>
                    </Motion.div>

                    {/* Block 7: Made for India */}
                    <Motion.div
                        className="bento-block bento-block--half"
                        variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                    >
                        <div className="bento-icon"><Globe size={19} color="#7EE8A2" strokeWidth={1.3} /></div>
                        <span className="bento-label">Localisation</span>
                        <h3 className="bento-title">Made for India</h3>
                        <p className="bento-desc">Low-data optimised, UPI-first, supports multilingual menus.</p>
                        <div className="bento-pill-list">
                            {['Hindi', 'Tamil', 'Bengali', 'UPI-first'].map(p => (
                                <span key={p} className="bento-pill">{p}</span>
                            ))}
                        </div>
                    </Motion.div>
                </Motion.div>
            </div>
        </section>
    );
}

/* ============================================================
   LIVE STATS
   ============================================================ */
function StatCard({ value, prefix = '', suffix = '', label, desc, delay }) {
    const [ref, count] = useCounter(value, 1200);
    return (
        <Motion.div className="ld-stat-card" ref={ref} {...fadeUp(delay)}>
            <span className="ld-stat-value">{prefix}{count}{suffix}</span>
            <p className="ld-stat-label">{label}</p>
            <p className="ld-stat-desc">{desc}</p>
        </Motion.div>
    );
}

function LiveStats() {
    return (
        <section className="ld-stats-section" id="stats">
            <div className="ld-stats-inner">
                <Motion.div style={{ textAlign: 'center' }} {...fadeUp(0)}>
                    <span className="ld-section-label">By The Numbers</span>
                    <h2 className="ld-section-title">The Impact Is <span className="ld-gradient-text">Real</span></h2>
                </Motion.div>

                <div className="ld-stats-grid">
                    <StatCard value={0}  suffix="%"    delay={0}    label="Revenue Leakage"         desc="Every order tracked" />
                    <StatCard value={30} suffix="%"    delay={0.08} label="Faster Table Turnaround" desc="Direct QR ordering" />
                    <StatCard value={2}  suffix=" min" delay={0.16} label="2-Minute Setup"          desc="No hardware required" />
                </div>

                <Motion.div className="ld-microstats" {...fadeUp(0.24)}>
                    {[
                        { icon: Clock,     label: '2-Minute Setup',       color: '#7EE8A2' },
                        { icon: Shield,    label: 'No Hardware Required', color: '#7EE8A2' },
                        { icon: Zap,       label: 'Live Kitchen Sync',    color: '#F5A623' },
                        { icon: QrCode,    label: 'Zero App Download',    color: '#7EE8A2' },
                    ].map((stat) => {
                        const StatIcon = stat.icon;
                        return (
                            <div key={stat.label} className="ld-microstat">
                                <StatIcon size={14} color={stat.color} strokeWidth={1.4} />
                                {stat.label}
                            </div>
                        );
                    })}
                </Motion.div>
            </div>
        </section>
    );
}

/* ============================================================
   PRICING
   ============================================================ */
const plans = [
    {
        name: 'Lite',
        pricing: {
            '1M': { price: 999, label: '/mo', save: null },
            '3M': { price: 2499, label: '/3mo', save: '17%', effective: 833 },
            '6M': { price: 3999, label: '/6mo', save: '33%', effective: 666 },
            '1Y': { price: 5999, label: '/yr', save: '50%', effective: 500 }
        },
        tagline: 'Essential tools to digitize your restaurant',
        features: [
            { text: 'Unlimited Digital Menu', ok: true  },
            { text: 'QR Generation & Live Tracking',  ok: true  },
            { text: 'Automated GST Billing',    ok: true  },
            { text: 'AI Concierge (TasteBot)', ok: false },
            { text: 'AI Business Analytics', ok: false },
        ],
        cta: 'Start 7-Day Trial', ctaStyle: 'ghost', featured: false,
    },
    {
        name: 'Pro',
        pricing: {
            '1M': { price: 2499, label: '/mo', save: null },
            '3M': { price: 6499, label: '/3mo', save: '13%', effective: 2166 },
            '6M': { price: 10499, label: '/6mo', save: '30%', effective: 1749 },
            '1Y': { price: 14999, label: '/yr', save: '50%', effective: 1250 }
        },
        tagline: 'Most popular for growing restaurants',
        features: [
            { text: 'Everything in Lite',          ok: true },
            { text: 'AI Concierge (TasteBot)',        ok: true, proIcon: true },
            { text: 'AI Business Analytics (Gemini)',  ok: true, proIcon: true },
            { text: 'Advanced Revenue Insights',          ok: true },
            { text: 'Priority WhatsApp Support',      ok: true },
        ],
        cta: 'Start 7-Day Pro Trial', ctaStyle: 'primary', featured: true,
    }
];

function Pricing({ currency }) {
    const [duration, setDuration] = useState('1M'); // '1M', '3M', '6M', '1Y'
    const cSym = currency === 'inr' ? '₹' : '₹'; // Default to INR

    const durations = [
        { id: '1M', label: 'Monthly' },
        { id: '3M', label: 'Quarterly' },
        { id: '6M', label: '6-Months' },
        { id: '1Y', label: 'Yearly' }
    ];

    return (
        <section className="ld-pricing-section" id="pricing">
            <div className="ld-pricing-inner">
                <Motion.div className="ld-pricing-header" {...fadeUp(0)}>
                    <span className="ld-section-label">Simple Pricing</span>
                    <h2 className="ld-section-title">Start Free, Scale as You <span className="ld-gradient-text">Grow</span></h2>
                    <p className="ld-section-sub" style={{ margin: '0 auto', textAlign: 'center' }}>No setup fees, no contracts, no surprises.</p>
                </Motion.div>

                <Motion.div className="flex justify-center mb-10" {...fadeUp(0.08)}>
                    <div className="flex gap-1.5 sm:gap-2.5 bg-[#111] p-2 sm:p-2.5 rounded-xl border border-[#222] relative overflow-x-auto max-w-full">
                        {durations.map(d => (
                            <button 
                                key={d.id}
                                onClick={() => setDuration(d.id)}
                                className="px-3 sm:px-6 py-2.5 rounded-lg text-[12.5px] sm:text-[14px] font-semibold transition-all relative z-10 whitespace-nowrap"
                                style={{
                                    color: duration === d.id ? '#111' : '#888',
                                }}
                            >
                                {duration === d.id && (
                                    <Motion.div
                                        layoutId="active-pill"
                                        className="absolute inset-0 bg-white rounded-lg -z-10"
                                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                                    />
                                )}
                                {d.label}
                                {d.id === '1Y' && (
                                    <span className="absolute -top-3 -right-3 text-[10px] font-black uppercase px-2 py-0.5 rounded-full shadow-lg" style={{ background: '#f5a623', color: '#000' }}>
                                        Save 50%
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </Motion.div>

                <Motion.div
                    className="ld-pricing-cards"
                    initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.12 }}
                    variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}
                >
                    {plans.map((plan) => {
                        const currentPrice = plan.pricing[duration];
                        return (
                            <Motion.div
                                key={plan.name}
                                className={`ld-pricing-card ${plan.featured ? 'featured' : ''} relative`}
                                variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: TWEEN_SMOOTH } }}
                            >
                                {plan.featured && <span className="ld-popular-badge">Most Popular</span>}
                                {currentPrice.save && duration !== '1Y' && (
                                    <span className="absolute top-4 right-4 text-[10px] font-bold bg-green-900/40 text-green-400 px-2.5 py-1 rounded-full border border-green-800/60">
                                        Save {currentPrice.save}
                                    </span>
                                )}
                                <p className={`ld-plan-name ${plan.featured ? 'featured-label' : ''}`}>{plan.name}</p>

                                <div className="ld-plan-price">
                                    <span className="ld-plan-currency">{cSym}</span>
                                    <AnimatePresence mode="wait">
                                        <Motion.span
                                            key={duration}
                                            className="ld-plan-amount"
                                            initial={{ opacity: 0, y: -10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            transition={{ duration: 0.18 }}
                                        >
                                            {currentPrice.price.toLocaleString()}
                                        </Motion.span>
                                    </AnimatePresence>
                                    <span className="ld-plan-period">{currentPrice.label}</span>
                                </div>

                                {currentPrice.effective ? (
                                    <p className="text-xs font-bold mt-1 mb-2" style={{ color: plan.featured ? '#f5a623' : '#60a5fa' }}>
                                        Effective: {cSym}{currentPrice.effective.toLocaleString()}/mo
                                    </p>
                                ) : (
                                    <div className="h-6 mt-1 mb-2"></div>
                                )}

                            <p className="ld-plan-tagline">{plan.tagline}</p>
                            <hr className="ld-plan-divider" />

                            <ul className="ld-plan-features">
                                {plan.features.map((f) => (
                                    <li key={f.text} className={`ld-plan-feature ${!f.ok ? 'disabled' : ''}`}>
                                        <span className={`ld-feature-check ${f.ok ? (f.proIcon ? 'pro-icon' : 'yes') : 'no'}`}>
                                            {f.ok
                                                ? (f.proIcon ? <Sparkles size={14} strokeWidth={2.5} color="#f5a623" /> : <CheckCircle2 size={13} strokeWidth={1.5} />)
                                                : <XCircle      size={13} strokeWidth={1.5} />}
                                        </span>
                                        {f.text}
                                    </li>
                                ))}
                            </ul>

                            <Link to="/signup" className={`ld-plan-btn ${plan.ctaStyle}`}>{plan.cta}</Link>
                        </Motion.div>
                        );
                    })}
                </Motion.div>
            </div>
        </section>
    );
}

/* ============================================================
   FOUNDER
   ============================================================ */
function FounderNote() {
    return (
        <section className="ld-founder-section" id="founder">
            <Motion.div className="ld-founder-inner" {...fadeUp(0)}>
                <div className="ld-founder-avatar">H</div>
                <span className="ld-founder-quote-icon">"</span>
                <p className="ld-founder-quote">
                    India has over 7.5 million food businesses, yet most still rely on handwritten pads
                    and printed menus. ScanDine was born from a simple belief: every restaurant owner —
                    from the chai stall in Varanasi to the fine-dine in Mumbai — deserves the same
                    cutting-edge tools that big chains use. We're not just building software.
                    We're digitizing the backbone of India's food economy.
                </p>
                <p className="ld-founder-name">Harshal Ghadge</p>
                <p className="ld-founder-title">Founder & CEO, ScanDine</p>

                <Motion.div className="ld-founder-pillars" {...fadeUp(0.18)}>
                    {[
                        { icon: Zap,        label: 'Fast Setup',      sub: 'Live in under 2 minutes' },
                        { icon: TrendingUp, label: 'Revenue-First',   sub: 'Built to grow your top line' },
                        { icon: Users,      label: 'Made for India',  sub: 'UPI, Hindi, low-data optimised' },
                    ].map((pillar) => {
                        const PillarIcon = pillar.icon;
                        return (
                            <div key={pillar.label} className="ld-founder-pillar">
                                <PillarIcon size={17} color="rgba(248,248,248,0.4)" strokeWidth={1.3} />
                                <div className="ld-founder-pillar-text">
                                    <p className="ld-founder-pillar-label">{pillar.label}</p>
                                    <p className="ld-founder-pillar-sub">{pillar.sub}</p>
                                </div>
                            </div>
                        );
                    })}
                </Motion.div>
            </Motion.div>
        </section>
    );
}

/* ============================================================
   CTA
   ============================================================ */
function CTASection() {
    return (
        <section className="ld-cta-section">
            <div className="ld-cta-inner">
                <Motion.h2 className="ld-cta-title" {...fadeUp(0)}>
                    Ready to Build Your{' '}
                    <span className="ld-gradient-text">Digital Restaurant?</span>
                </Motion.h2>
                <Motion.p className="ld-cta-sub" {...fadeUp(0.07)}>
                    Get free hands-on onboarding for your restaurant or cafe today.
                </Motion.p>
                <Motion.div className="ld-cta-actions" {...fadeUp(0.13)}>
                    <Link to="/signup" className="ld-btn-primary" style={{ fontSize: 14.5, padding: '14px 34px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        Get Started for Free <ArrowRight size={15} strokeWidth={2} />
                    </Link>
                    <a href="#pricing" className="ld-btn-secondary">View Pricing</a>
                </Motion.div>
                <Motion.p className="ld-cta-footnote" {...fadeIn(0.22)}>
                    ✓ No credit card &nbsp;·&nbsp; ✓ Setup in 2 minutes &nbsp;·&nbsp; ✓ Cancel anytime
                </Motion.p>
            </div>
        </section>
    );
}

/* ============================================================
   FOOTER
   ============================================================ */
function FooterBar() {
    return (
        <footer className="ld-footer bg-gray-950 pt-16 pb-8 border-t border-gray-900 mt-20 relative overflow-hidden" style={{ textAlign: "left" }}>
            {/* Ambient bg glow */}
            <div
                className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full pointer-events-none"
                style={{ background: 'radial-gradient(ellipse at center, rgba(30, 58, 138, 0.14) 0%, transparent 70%)' }}
            />

            <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-12 relative z-10 mb-12">
                <div className="md:col-span-2">
                    <div className="flex items-center gap-2 mb-4">
                        <QrCode size={20} color="#3b82f6" strokeWidth={2} />
                        <span className="text-xl font-bold text-white tracking-tight">ScanDine</span>
                    </div>
                    <p className="text-gray-400 text-sm leading-relaxed max-w-sm mb-6">
                        Digitizing the backbone of India's food economy. Turn every table into a revenue machine with seamless QR-code ordering and payments.
                    </p>
                    <div className="flex gap-4">
                        <div className="w-8 h-8 rounded-full bg-gray-900 border border-gray-800 flex items-center justify-center text-gray-500 hover:text-white hover:border-gray-700 transition-colors cursor-pointer">
                            <span className="text-xs font-bold">X</span>
                        </div>
                    </div>
                </div>

                <div>
                    <h4 className="text-white font-semibold mb-4 text-sm tracking-widest uppercase">Platform</h4>
                    <ul className="space-y-3 text-sm text-gray-400">
                        <li><a href="#how-it-works" className="hover:text-white transition-colors">How it Works</a></li>
                        <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                        <li><a href="#pricing" className="hover:text-white transition-colors">Pricing</a></li>
                        <li><Link to="/login" className="hover:text-white transition-colors">Admin Login</Link></li>
                    </ul>
                </div>

                <div>
                    <h4 className="text-white font-semibold mb-4 text-sm tracking-widest uppercase">Contact & Sales</h4>
                    <ul className="space-y-4 text-sm text-gray-400">
                        <li>
                            <a href="https://wa.me/917498183055?text=Hi%20ScanDine%20Team%2C%20I%20would%20like%20to%20learn%20more%20about%20ScanDine%20for%20my%20restaurant." target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 hover:text-[#25D366] transition-colors group">
                                <MessageCircle size={18} className="text-gray-500 group-hover:text-[#25D366] mt-0.5" />
                                <div>
                                    <p className="font-medium text-white group-hover:text-[#25D366]">WhatsApp Support</p>
                                    <p className="text-xs mt-0.5 opacity-80">+91 74981 83055</p>
                                </div>
                            </a>
                        </li>
                        <li>
                            <a href="tel:+917498183055" className="flex items-start gap-3 hover:text-blue-400 transition-colors group">
                                <Phone size={18} className="text-gray-500 group-hover:text-blue-400 mt-0.5" />
                                <div>
                                    <p className="font-medium text-white group-hover:text-blue-400">Sales Inquiry</p>
                                    <p className="text-xs mt-0.5 opacity-80">+91 74981 83055</p>
                                </div>
                            </a>
                        </li>
                        <li>
                            <a href="mailto:hello@scandine.com?subject=ScanDine%20Inquiry" className="flex items-start gap-3 hover:text-blue-400 transition-colors group">
                                <Mail size={18} className="text-gray-500 group-hover:text-blue-400 mt-0.5" />
                                <div>
                                    <p className="font-medium text-white group-hover:text-blue-400">Email Us</p>
                                    <p className="text-xs mt-0.5 opacity-80">hello@scandine.com</p>
                                </div>
                            </a>
                        </li>
                    </ul>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 pt-8 border-t border-gray-800/50 flex flex-col md:flex-row justify-between items-center gap-4 relative z-10">
                <p className="text-xs text-gray-500">© 2026 <b>ScanDine</b>. Made with ❤️ for India's restaurants.</p>
                <div className="flex gap-6 text-xs text-gray-500">
                    <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
                    <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
                </div>
            </div>
        </footer>
    );
}

/* ============================================================
   LEAD FORM MODAL
   ============================================================ */
function LeadFormModal({ onClose }) {
    const [formData, setFormData] = useState({ name: '', cafeName: '', phone: '' });
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await addDoc(collection(db, 'leads'), {
                ...formData,
                status: 'new',
                created_at: serverTimestamp()
            });
            setSubmitted(true);
            setTimeout(() => {
                setSubmitted(false);
                setFormData({ name: '', cafeName: '', phone: '' });
                onClose();
            }, 3000);
        } catch (error) {
            console.error("Error submitting lead: ", error);
            alert("Oops! Something went wrong. Please try WhatsApp instead.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
            <Motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-md bg-[#0a0f1c] border border-gray-800 rounded-2xl shadow-2xl p-6 md:p-8 overflow-hidden"
                style={{ textAlign: "left" }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Background Glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-32 bg-blue-600/20 blur-[60px] pointer-events-none" />

                <button 
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 text-gray-400 hover:text-white bg-gray-900 hover:bg-gray-800 rounded-full transition-colors z-10"
                >
                    <XCircle size={20} />
                </button>

                    {submitted ? (
                        <div className="text-center py-12 relative z-10">
                            <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                                <CheckCircle2 size={32} className="text-green-500" />
                            </div>
                            <h3 className="text-2xl font-bold text-white mb-2">You're on the list!</h3>
                            <p className="text-gray-400">Our team will reach out to you within 24 hours to help you set up ScanDine.</p>
                        </div>
                    ) : (
                        <div className="relative z-10">
                            <h3 className="text-2xl font-bold text-white mb-2 tracking-tight">Request Access</h3>
                            <p className="text-gray-400 text-sm mb-8">Skip the queue. Leave your details and we'll onboard your restaurant personally.</p>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Your Name</label>
                                    <input 
                                        required 
                                        type="text" 
                                        value={formData.name}
                                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                                        placeholder="e.g. Rahul Sharma" 
                                        className="w-full bg-gray-900 border border-gray-800 focus:border-blue-500 text-white rounded-xl px-4 py-3 outline-none transition-colors"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Restaurant / Cafe Name</label>
                                    <input 
                                        required 
                                        type="text" 
                                        value={formData.cafeName}
                                        onChange={(e) => setFormData({...formData, cafeName: e.target.value})}
                                        placeholder="e.g. The Daily Roast" 
                                        className="w-full bg-gray-900 border border-gray-800 focus:border-blue-500 text-white rounded-xl px-4 py-3 outline-none transition-colors"
                                    />
                                </div>
                                <div className="mb-6">
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Phone Number</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <span className="text-gray-500 font-medium">+91</span>
                                        </div>
                                        <input 
                                            required 
                                            type="tel" 
                                            value={formData.phone}
                                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                                            placeholder="99999 99999" 
                                            className="w-full bg-gray-900 border border-gray-800 focus:border-blue-500 text-white rounded-xl pl-12 pr-4 py-3 outline-none transition-colors"
                                        />
                                    </div>
                                </div>

                                <button 
                                    type="submit" 
                                    disabled={submitting}
                                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl py-3.5 flex items-center justify-center gap-2 transition-colors mt-4"
                                >
                                    {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Get Early Access'}
                                </button>
                            </form>
                        </div>
                    )}
                </Motion.div>
        </div>
    );
}

/* ============================================================
   PAGE
   ============================================================ */
export default function LandingPage() {
    const { user, loading } = useAuth();
    const navigate = useNavigate();
    const [showLeadForm, setShowLeadForm] = useState(false);
    const [currency, setCurrency] = useState('inr');
    const [isPageReady, setIsPageReady] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setIsPageReady(true), 800);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        if (!loading && user) {
            if (user.uid === import.meta.env.VITE_SUPER_ADMIN_UID) {
                navigate('/super-admin-portal', { replace: true });
            } else {
                navigate('/admin', { replace: true });
            }
        }
    }, [user, loading, navigate]);

    if (loading || !isPageReady) {
        return (
            <div className="landing-root min-h-screen bg-[#071209] flex flex-col pt-24 px-6 md:px-12">
                <div className="animate-pulse space-y-12 max-w-5xl mx-auto w-full">
                    <div className="h-20 bg-[#111] border border-[#222] rounded-3xl w-3/4 mx-auto"></div>
                    <div className="h-8 bg-[#111] border border-[#222] rounded-xl w-1/2 mx-auto mt-6"></div>
                    <div className="h-14 bg-[#111] border border-[#222] rounded-full w-56 mx-auto mt-8"></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-24">
                        <div className="h-80 bg-[#111] border border-[#222] rounded-3xl w-full"></div>
                        <div className="h-80 bg-[#111] border border-[#222] rounded-3xl w-full"></div>
                    </div>
                </div>
            </div>
        );
    }

    if (user) return null; // Prevent flash of landing page before redirect

    return (
        <MotionConfig reducedMotion="user">
        <div className="landing-root">
            <Navbar currency={currency} setCurrency={setCurrency} />
            
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white text-center py-2.5 px-4 shadow-lg text-sm font-bold tracking-wide fixed top-16 md:top-20 left-0 w-full z-40 transform-gpu">
                🎉 No Credit Card Required. Get full Pro access for 14 days and see your revenue grow.
            </div>

            <div className="pt-24 md:pt-28">
                <Hero />
            </div>

            <PainPoint />
            <HowItWorks />
            <BentoFeatures />
            <LiveStats />
            <Pricing currency={currency} />
            <FounderNote />
            <CTASection />
            <FooterBar />

            {/* Floating WhatsApp Button */}
            <a 
                href="https://wa.me/917498183055?text=Hi%20ScanDine%20Team%2C%20I%20would%20like%20to%20know%20more%20about%20ScanDine." 
                target="_blank" 
                rel="noopener noreferrer" 
                className="fixed bottom-6 right-6 bg-[#25D366] text-white p-4 rounded-full shadow-[0_4px_20px_rgba(37,211,102,0.4)] hover:scale-110 transition-transform z-40 flex items-center gap-2 group transform-gpu"
            >
               <MessageCircle className="w-6 h-6" />
               <span className="max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-xs transition-all duration-300 font-bold text-sm group-hover:ml-1 group-hover:mr-2">
                   Chat with Us
               </span>
            </a>

            <AnimatePresence>
                {showLeadForm && (
                    <LeadFormModal onClose={() => setShowLeadForm(false)} />
                )}
            </AnimatePresence>
        </div>
        </MotionConfig>
    );
}
