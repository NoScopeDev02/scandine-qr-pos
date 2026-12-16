import { useState, useEffect } from "react";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { Percent, Save, ToggleLeft, ToggleRight, Info, CheckCircle2 } from "lucide-react";

export default function Taxes() {
    const { user } = useAuth();
    const restaurantId = user?.uid;

    const [gstEnabled, setGstEnabled]         = useState(true);
    const [gstPercent, setGstPercent]         = useState(5);
    const [serviceCharge, setServiceCharge]   = useState(0);
    const [saving, setSaving]                 = useState(false);
    const [saved, setSaved]                   = useState(false);
    const [loading, setLoading]               = useState(true);

    // Live-sync from Firestore
    useEffect(() => {
        if (!restaurantId) return;
        const unsub = onSnapshot(doc(db, "restaurants", restaurantId), (snap) => {
            if (snap.exists()) {
                const d = snap.data();
                setGstEnabled(d.gst_enabled   !== undefined ? d.gst_enabled   : true);
                setGstPercent(d.gst_percent    !== undefined ? d.gst_percent   : 5);
                setServiceCharge(d.service_charge !== undefined ? d.service_charge : 0);
            }
            setLoading(false);
        });
        return () => unsub();
    }, [restaurantId]);

    const handleSave = async () => {
        if (!restaurantId) return;
        setSaving(true);
        try {
            await updateDoc(doc(db, "restaurants", restaurantId), {
                gst_enabled:    gstEnabled,
                gst_percent:    parseFloat(gstPercent)   || 0,
                service_charge: parseFloat(serviceCharge) || 0,
            });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (e) {
            console.error("Failed to save tax settings", e);
        } finally {
            setSaving(false);
        }
    };

    // Preview calculation
    const sampleSubtotal   = 500;
    const gstAmt           = gstEnabled ? (sampleSubtotal * (parseFloat(gstPercent) || 0)) / 100 : 0;
    const cgst             = gstAmt / 2;
    const sgst             = gstAmt / 2;
    const svcAmt           = parseFloat(serviceCharge) || 0;
    const grandTotal       = sampleSubtotal + gstAmt + svcAmt;

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "2px solid var(--blue)" }} />
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                    <h1 className="text-2xl font-black" style={{ color: "var(--text)" }}>
                        Tax &amp; Charges
                    </h1>
                    <p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
                        Configure GST and service charges applied to every bill.
                    </p>
                </div>

                <button
                    id="save-tax-settings-btn"
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all disabled:opacity-60 shadow-lg"
                    style={{
                        background: saved ? "var(--surface-2)" : "var(--blue)",
                        color: "#fff",
                        boxShadow: saved ? "none" : "0 4px 12px rgba(59,130,246,0.35)",
                    }}
                >
                    {saved
                        ? <><CheckCircle2 className="w-4 h-4" /> Saved!</>
                        : saving
                            ? <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> Saving…</>
                            : <><Save className="w-4 h-4" /> Save Settings</>
                    }
                </button>
            </div>

            {/* GST Toggle Card */}
            <div
                className="rounded-2xl p-6 space-y-5"
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
            >
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-bold" style={{ color: "var(--text)" }}>
                            GST (Goods &amp; Services Tax)
                        </h2>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                            Applies CGST + SGST split equally across all invoices.
                        </p>
                    </div>
                    {/* Toggle */}
                    <button
                        id="gst-toggle-btn"
                        onClick={() => setGstEnabled(v => !v)}
                        className="transition-transform active:scale-95"
                    >
                        {gstEnabled
                            ? <ToggleRight className="w-10 h-10 text-blue-500" />
                            : <ToggleLeft  className="w-10 h-10" style={{ color: "var(--text-muted)" }} />
                        }
                    </button>
                </div>

                {gstEnabled && (
                    <div className="space-y-4 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "var(--text-muted)" }}>
                                GST Percentage (%)
                            </label>
                            <div className="flex items-center gap-3">
                                <div className="relative">
                                    <input
                                        id="gst-percent-input"
                                        type="number"
                                        min="0"
                                        max="28"
                                        step="0.5"
                                        value={gstPercent}
                                        onChange={e => setGstPercent(e.target.value)}
                                        className="w-28 pl-3 pr-8 py-2.5 rounded-xl text-sm font-bold transition-colors"
                                        style={{
                                            background: "var(--surface-2)",
                                            border: "1px solid var(--border)",
                                            color: "var(--text)",
                                            outline: "none",
                                        }}
                                    />
                                    <Percent className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--text-muted)" }} />
                                </div>

                                {/* Preset buttons */}
                                <div className="flex gap-2 flex-wrap">
                                    {[5, 12, 18, 28].map(v => (
                                        <button
                                            key={v}
                                            onClick={() => setGstPercent(v)}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all border"
                                            style={{
                                                background: gstPercent == v ? "var(--blue)" : "var(--surface-2)",
                                                color: gstPercent == v ? "#fff" : "var(--text-muted)",
                                                border: `1px solid ${gstPercent == v ? "var(--blue)" : "var(--border)"}`,
                                            }}
                                        >
                                            {v}%
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div
                                className="mt-3 flex items-start gap-2 p-3 rounded-xl text-xs"
                                style={{ background: "var(--blue-glow)", color: "var(--text-muted)" }}
                            >
                                <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-blue-400" />
                                CGST = {(parseFloat(gstPercent) || 0) / 2}% &nbsp;|&nbsp; SGST = {(parseFloat(gstPercent) || 0) / 2}%
                                &nbsp;—&nbsp; Each is split equally as required by Indian GST law.
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Service Charge Card */}
            <div
                className="rounded-2xl p-6"
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
            >
                <h2 className="text-base font-bold mb-1" style={{ color: "var(--text)" }}>
                    Service Charge
                </h2>
                <p className="text-xs mb-4" style={{ color: "var(--text-muted)" }}>
                    A flat fee added to every bill (e.g. ₹20 per table). Set to 0 to disable.
                </p>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold" style={{ color: "var(--text-muted)" }}>₹</span>
                        <input
                            id="service-charge-input"
                            type="number"
                            min="0"
                            step="1"
                            value={serviceCharge}
                            onChange={e => setServiceCharge(e.target.value)}
                            className="w-32 pl-7 pr-3 py-2.5 rounded-xl text-sm font-bold transition-colors"
                            style={{
                                background: "var(--surface-2)",
                                border: "1px solid var(--border)",
                                color: "var(--text)",
                                outline: "none",
                            }}
                        />
                    </div>
                    {[0, 20, 50].map(v => (
                        <button
                            key={v}
                            onClick={() => setServiceCharge(v)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                            style={{
                                background: serviceCharge == v ? "var(--blue)" : "var(--surface-2)",
                                color: serviceCharge == v ? "#fff" : "var(--text-muted)",
                                border: `1px solid ${serviceCharge == v ? "var(--blue)" : "var(--border)"}`,
                            }}
                        >
                            {v === 0 ? "None" : `₹${v}`}
                        </button>
                    ))}
                </div>
            </div>

            {/* Live Preview Card */}
            <div
                className="rounded-2xl p-6"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
            >
                <h2 className="text-sm font-bold uppercase tracking-widest mb-4" style={{ color: "var(--text-muted)" }}>
                    Bill Preview (Sample ₹500 order)
                </h2>
                <div className="space-y-2.5 text-sm">
                    {[
                        { label: "Subtotal",    value: sampleSubtotal },
                        ...(gstEnabled ? [
                            { label: `CGST (${(parseFloat(gstPercent)||0)/2}%)`, value: cgst },
                            { label: `SGST (${(parseFloat(gstPercent)||0)/2}%)`, value: sgst },
                        ] : []),
                        ...(svcAmt > 0 ? [{ label: "Service Charge", value: svcAmt }] : []),
                    ].map(row => (
                        <div key={row.label} className="flex justify-between items-center">
                            <span style={{ color: "var(--text-muted)" }}>{row.label}</span>
                            <span className="font-semibold" style={{ color: "var(--text)" }}>₹{row.value.toFixed(2)}</span>
                        </div>
                    ))}
                    <div
                        className="flex justify-between items-center pt-3 mt-3 border-t font-black text-base"
                        style={{ borderColor: "var(--border)", color: "var(--text)" }}
                    >
                        <span>Grand Total</span>
                        <span className="text-blue-500">₹{grandTotal.toFixed(2)}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
