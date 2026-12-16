import { useState, useEffect } from "react";
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
    ensureTableTokens,
    generateSessionPin,
    generateTableToken,
    getRestaurantDisplayName,
    getRestaurantSlug,
    getRestaurantTaxRates,
    getTableSecurityMode,
    isStoreAcceptingOrders,
} from "../../utils/restaurantHelpers";
import { Save, QrCode, Link as LinkIcon, Building2, LayoutGrid, Utensils, AlertTriangle, Trash2, Printer, Download, MessageCircle, X, RefreshCw, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from 'qrcode.react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export default function Settings() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    
    // QR Code Generator States
    const [qrModalTable, setQrModalTable] = useState(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

    // Restaurant State
    const [restaurantName, setRestaurantName] = useState("");
    const [slug, setSlug] = useState("");
    const [totalTables, setTotalTables] = useState("");
    const [cuisineType, setCuisineType] = useState("");
    const [upiId, setUpiId] = useState("");
    const [gstPercent, setGstPercent] = useState("");
    const [serviceChargePercent, setServiceChargePercent] = useState("");
    const [tablesData, setTablesData] = useState({});
    const [allowLegacyTableUrls, setAllowLegacyTableUrls] = useState(false);
    const [tableSecurityMode, setTableSecurityMode] = useState("pin");
    const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
    const [regeneratingTable, setRegeneratingTable] = useState(null);

    const restaurantId = user?.uid;

    useEffect(() => {
        const fetchRestaurantInfo = async () => {
            if (!restaurantId) return;
            try {
                const docRef = doc(db, "restaurants", restaurantId);
                const docSnap = await getDoc(docRef);

                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const rates = getRestaurantTaxRates(data);
                    setRestaurantName(getRestaurantDisplayName(data, ""));
                    setSlug(getRestaurantSlug(data));
                    const tablesCount = data.total_tables ?? data.totalTables;
                    setTotalTables(tablesCount ? String(tablesCount) : "");
                    setCuisineType(data.cuisine_type || "");
                    setUpiId(data.upi_id || "");
                    setGstPercent(String(rates.gst_percent));
                    setServiceChargePercent(String(rates.service_charge_percent));
                    setTablesData(data.tables || {});
                    setAllowLegacyTableUrls(data.allow_legacy_table_urls === true);
                    setTableSecurityMode(getTableSecurityMode(data));
                    setIsAcceptingOrders(isStoreAcceptingOrders(data));
                }
            } catch (error) {
                console.error("Error fetching restaurant data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchRestaurantInfo();
    }, [restaurantId]);

    const generateSlug = (name) => {
        return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!restaurantName || !totalTables || !slug) return;

        setIsSaving(true);
        try {
            const numTables = parseInt(totalTables, 10);
            const restRef = doc(db, "restaurants", restaurantId);
            const latestSnap = await getDoc(restRef);
            const latestTables = latestSnap.exists() ? (latestSnap.data().tables || tablesData) : tablesData;
            const updatedTables = ensureTableTokens(latestTables, numTables);

            const secretsRef = doc(db, "restaurants", restaurantId, "private", "secrets");
            const secretsSnap = await getDoc(secretsRef);
            const existingPins = secretsSnap.exists() ? (secretsSnap.data().pins || {}) : {};
            const updatedPins = { ...existingPins };
            for (let i = 1; i <= numTables; i++) {
                if (!updatedPins[String(i)]) {
                    updatedPins[String(i)] = generateSessionPin();
                }
            }

            await Promise.all([
                setDoc(restRef, {
                    id: restaurantId,
                    name: restaurantName,
                    restaurantName: restaurantName,
                    slug: slug,
                    restaurant_slug: slug,
                    total_tables: numTables,
                    tables: updatedTables,
                    allow_legacy_table_urls: allowLegacyTableUrls,
                    table_security_mode: tableSecurityMode,
                    is_accepting_orders: isAcceptingOrders,
                    cuisine_type: cuisineType,
                    upi_id: upiId,
                    gst_percent: parseFloat(gstPercent) || 0,
                    service_charge_percent: parseFloat(serviceChargePercent) || 0,
                    owner_uid: restaurantId,
                    updated_at: serverTimestamp()
                }, { merge: true }),
                setDoc(secretsRef, { pins: updatedPins }, { merge: true }),
            ]);

            setTablesData(updatedTables);
            alert("Settings saved successfully! Secure table QR links are up to date.");
        } catch (error) {
            console.error("Error saving settings:", error);
            alert("Failed to save settings.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleRegenerateTableToken = async (tableNum) => {
        if (!restaurantId) return;
        if (!window.confirm(`Regenerate secure QR token for Table ${tableNum}? Previously printed/shared QR links for Table ${tableNum} will stop working immediately.`)) {
            return;
        }
        setRegeneratingTable(tableNum);
        try {
            const newToken = generateTableToken();
            const key = String(tableNum);
            const existing = tablesData?.[key] || {};
            const updatedEntry = {
                ...existing,
                number: tableNum,
                token: newToken,
                last_cleared_at: existing.last_cleared_at ?? null,
            };
            await updateDoc(doc(db, "restaurants", restaurantId), {
                [`tables.${key}`]: updatedEntry,
            });
            setTablesData(prev => ({
                ...prev,
                [key]: updatedEntry,
            }));
        } catch (error) {
            console.error("Failed to regenerate table token:", error);
            alert("Failed to regenerate QR token.");
        } finally {
            setRegeneratingTable(null);
        }
    };

    // --- DATA MANAGEMENT ACTIONS ---
    const handleForceClearTables = async () => {
        if (!window.confirm("Are you sure you want to forcibly clear ALL active tables? This will archive every currently active order.")) return;
        
        try {
            // 1. Fetch ALL orders for this restaurant (to avoid Composite Index errors)
            const q = query(
                collection(db, "orders"),
                where("restaurantId", "==", restaurantId)
            );
            const snapshot = await getDocs(q);
            let clearedOrdersCount = 0;

            const batch = writeBatch(db);
            
            if (!snapshot.empty) {
                snapshot.docs.forEach(d => {
                    const data = d.data();
                    if (!data.is_archived) {
                        batch.update(d.ref, { status: "completed", is_archived: true });
                        clearedOrdersCount++;
                    }
                });
            }
            
            // 2. Fetch ALL service requests for this restaurant (to avoid Composite Index errors)
            const reqQ = query(
                collection(db, "service_requests"),
                where("restaurantId", "==", restaurantId)
            );
            const reqSnap = await getDocs(reqQ);
            let clearedRequestsCount = 0;

            if (!reqSnap.empty) {
                reqSnap.docs.forEach(d => {
                    const data = d.data();
                    if (data.status === "pending") {
                        batch.update(d.ref, { status: "resolved" });
                        clearedRequestsCount++;
                    }
                });
            }

            // 3. Stamp last_cleared_at, lock all tables, and rotate all session PINs
            const count = parseInt(totalTables, 10) || Object.keys(tablesData || {}).length;
            const tableClearUpdates = {};
            const rotatedPins = {};
            for (let i = 1; i <= count; i++) {
                tableClearUpdates[`tables.${i}.last_cleared_at`] = serverTimestamp();
                tableClearUpdates[`tables.${i}.is_open`] = false;
                rotatedPins[String(i)] = generateSessionPin();
            }
            if (Object.keys(tableClearUpdates).length > 0) {
                batch.update(doc(db, "restaurants", restaurantId), tableClearUpdates);
                batch.set(
                    doc(db, "restaurants", restaurantId, "private", "secrets"),
                    { pins: rotatedPins },
                    { merge: true }
                );
            }

            await batch.commit();

            alert(`Successfully cleared ${clearedOrdersCount} active orders and ${clearedRequestsCount} service requests.`);
        } catch (error) {
            console.error("Error clearing tables:", error);
            alert(`Failed to clear tables: \n${error.message}`);
        }
    };

    const handleWipeTestOrders = async () => {
        const confirm1 = window.confirm("⚠️ WARNING: This will PERMANENTLY DELETE every single order (history included) for your restaurant. Proceed?");
        if (!confirm1) return;
        const confirm2 = window.prompt("Type 'DELETE' to confirm wiping all test orders:");
        if (confirm2 !== "DELETE") return;
        
        try {
            const q = query(collection(db, "orders"), where("restaurantId", "==", restaurantId));
            const snapshot = await getDocs(q);
            
            if (snapshot.empty) {
                alert("No orders found to delete.");
                return;
            }

            // Firestore batches have a 500 operation limit
            let batch = writeBatch(db);
            let count = 0;
            
            for (const docSnapshot of snapshot.docs) {
                batch.delete(docSnapshot.ref);
                count++;
                if (count % 450 === 0) {
                    await batch.commit();
                    batch = writeBatch(db);
                }
            }
            if (count % 450 !== 0) await batch.commit(); // commit remainder
            
            alert(`Successfully wiped ${count} test orders from the database.`);
        } catch (error) {
            console.error("Error wiping orders:", error);
            alert("Failed to wipe test orders.");
        }
    };

    const qrUrls = [];
    const numTables = parseInt(totalTables, 10) || 0;
    if (slug && numTables > 0) {
        for (let i = 1; i <= numTables; i++) {
            const token = tablesData?.[String(i)]?.token;
            if (token) {
                qrUrls.push({
                    table: i,
                    token,
                    url: `${window.location.origin}/${slug}/table/${token}`
                });
            }
        }
    }

    // ─── QR Export Handlers ───
    const handleDownloadJPG = async () => {
        const frame = document.getElementById("printable-qr-frame");
        if (!frame) return;
        setIsGeneratingPdf(true);
        try {
            const canvas = await html2canvas(frame, { scale: 3, useCORS: true });
            const dataUrl = canvas.toDataURL("image/jpeg", 1.0);
            const link = document.createElement("a");
            link.download = `${slug}_Table_${qrModalTable}_QR.jpg`;
            link.href = dataUrl;
            link.click();
        } catch (err) { console.error("Error generating JPG:", err); }
        finally { setIsGeneratingPdf(false); }
    };

    const handleDownloadPDF = async () => {
        const frame = document.getElementById("printable-qr-frame");
        if (!frame) return;
        setIsGeneratingPdf(true);
        try {
            const canvas = await html2canvas(frame, { scale: 3, useCORS: true });
            const imgData = canvas.toDataURL("image/jpeg", 1.0);
            const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: "a4" });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const imgProps = pdf.getImageProperties(imgData);
            const margin = 40;
            const targetWidth = pdfWidth - margin * 2;
            const targetHeight = (imgProps.height * targetWidth) / imgProps.width;
            
            pdf.addImage(imgData, "JPEG", margin, (pdfHeight - targetHeight)/2, targetWidth, targetHeight);
            pdf.save(`${slug}_Table_${qrModalTable}_QR.pdf`);
        } catch (err) { console.error("Error generating PDF:", err); }
        finally { setIsGeneratingPdf(false); }
    };

    const handleBulkPrint = async () => {
        if (!qrUrls.length) return alert("No tables generated.");
        setIsGeneratingPdf(true);
        try {
            const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: "a4" });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const margin = 40;

            for (let i = 0; i < qrUrls.length; i++) {
                const { table } = qrUrls[i];
                const frame = document.getElementById(`qr-frame-${table}`);
                if (!frame) continue;
                
                const canvas = await html2canvas(frame, { scale: 3, useCORS: true });
                const imgData = canvas.toDataURL("image/jpeg", 1.0);
                const imgProps = pdf.getImageProperties(imgData);
                const targetWidth = pdfWidth - margin * 2;
                const targetHeight = (imgProps.height * targetWidth) / imgProps.width;
                
                if (i > 0) pdf.addPage();
                pdf.addImage(imgData, "JPEG", margin, (pdfHeight - targetHeight)/2, targetWidth, targetHeight);
            }
            pdf.save(`${slug}_All_QRs.pdf`);
        } catch (err) { console.error("Error generating Bulk PDF:", err); alert("Failed to generate PDF"); }
        finally { setIsGeneratingPdf(false); }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto pb-12">
            <h1 className="text-2xl font-bold text-gray-900 mb-6">Restaurant Settings</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Configuration Form */}
                <div className="glass-panel p-6 rounded-2xl h-fit">
                    <h2 className="text-lg font-semibold text-gray-800 mb-5 flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-blue-600" />
                        General Information
                    </h2>

                    <form onSubmit={handleSave} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Restaurant Name *</label>
                            <input
                                type="text"
                                required
                                value={restaurantName}
                                onChange={(e) => {
                                    setRestaurantName(e.target.value);
                                    if (!slug || slug === generateSlug(restaurantName)) {
                                        setSlug(generateSlug(e.target.value));
                                    }
                                }}
                                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                placeholder="e.g. The Streeters"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">URL Slug *</label>
                            <div className="flex bg-gray-50 rounded-xl border border-gray-200 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 transition-all">
                                <span className="px-3 py-2 bg-gray-100 text-gray-500 border-r border-gray-200 text-sm flex items-center">
                                    /
                                </span>
                                <input
                                    type="text"
                                    required
                                    value={slug}
                                    onChange={(e) => setSlug(generateSlug(e.target.value))}
                                    className="flex-1 px-3 py-2 bg-transparent outline-none text-gray-700"
                                    placeholder="the-streeters"
                                />
                            </div>
                            <p className="text-xs text-gray-500 mt-1">This will be used in your QR code URLs.</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
                                <LayoutGrid className="w-4 h-4" /> Total Number of Tables *
                            </label>
                            <input
                                type="number"
                                required
                                min="1"
                                value={totalTables}
                                onChange={(e) => setTotalTables(e.target.value)}
                                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                placeholder="e.g. 15"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
                                <Utensils className="w-4 h-4" /> Cuisine Type
                            </label>
                            <input
                                type="text"
                                value={cuisineType}
                                onChange={(e) => setCuisineType(e.target.value)}
                                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                placeholder="e.g. Italian, Fast Food, Cafe"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
                                <QrCode className="w-4 h-4 text-purple-600" /> Merchant UPI ID (for payments)
                            </label>
                            <input
                                type="text"
                                value={upiId}
                                onChange={(e) => setUpiId(e.target.value)}
                                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                                placeholder="e.g. merchant@sbi"
                            />
                            <p className="text-xs text-gray-500 mt-1">Customers will scan this ID via QR at checkout.</p>
                        </div>

                        {/* ── Billing & Taxes ── */}
                        <div className="pt-4 border-t border-gray-100">
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Billing &amp; Taxes</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">GST %</label>
                                    <input
                                        type="number"
                                        min="0" max="100" step="0.5"
                                        value={gstPercent}
                                        onChange={(e) => setGstPercent(e.target.value)}
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                        placeholder="e.g. 5"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Service Charge %</label>
                                    <input
                                        type="number"
                                        min="0" max="100" step="0.5"
                                        value={serviceChargePercent}
                                        onChange={(e) => setServiceChargePercent(e.target.value)}
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                        placeholder="e.g. 2"
                                    />
                                </div>
                            </div>
                            <p className="text-xs text-gray-500 mt-2">These percentages are applied automatically to all customer bills.</p>
                        </div>

                        {/* ── QR Table Security ── */}
                        <div className="pt-4 border-t border-gray-100 space-y-3">
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                Anti-Fake-Order &amp; QR Security
                            </p>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Table Ordering Protection
                                </label>
                                <select
                                    value={tableSecurityMode}
                                    onChange={(e) => setTableSecurityMode(e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-800 outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="pin">Waiter Unlock + 4-Digit Table PIN (Recommended)</option>
                                    <option value="unlock_only">Waiter Unlock Only (No Guest PIN)</option>
                                    <option value="open">Instant QR Scan (No Waiter Unlock)</option>
                                </select>
                                <p className="text-xs text-gray-500 mt-1">
                                    Stops anyone who photographed a table QR from placing fake orders from home.
                                </p>
                            </div>

                            <label className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isAcceptingOrders}
                                    onChange={(e) => setIsAcceptingOrders(e.target.checked)}
                                    className="mt-1 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <div>
                                    <span className="block text-sm font-semibold text-gray-800">
                                        Store Open (Accepting Orders)
                                    </span>
                                    <span className="block text-xs text-gray-500 mt-0.5">
                                        Uncheck when closed to block all incoming QR orders while keeping the menu viewable.
                                    </span>
                                </div>
                            </label>

                            <label className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={allowLegacyTableUrls}
                                    onChange={(e) => setAllowLegacyTableUrls(e.target.checked)}
                                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <div>
                                    <span className="block text-sm font-semibold text-gray-800">
                                        Allow Legacy Numeric URLs (/table/1)
                                    </span>
                                    <span className="block text-xs text-gray-500 mt-0.5">
                                        Keep disabled (recommended) so guests cannot guess other table numbers in the URL.
                                    </span>
                                </div>
                            </label>
                        </div>

                        <button
                            type="submit"
                            disabled={isSaving}
                            className="w-full mt-6 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            <Save className="w-5 h-5" />
                            {isSaving ? "Saving..." : "Save Settings"}
                        </button>
                    </form>
                </div>

                {/* QR Code Generator Viewer */}
                <div className="glass-panel p-6 rounded-2xl flex flex-col h-[500px]">
                    <div className="flex justify-between items-center mb-5">
                        <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                            <QrCode className="w-5 h-5 text-indigo-600" />
                            Table QR Links
                        </h2>
                        <div className="flex items-center gap-3">
                            <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full text-sm font-medium">
                                {qrUrls.length} Tables
                            </span>
                            <button
                                onClick={handleBulkPrint}
                                disabled={isGeneratingPdf || qrUrls.length === 0}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-1.5 px-4 rounded-lg transition-all shadow-sm flex items-center gap-2 text-sm disabled:opacity-50"
                            >
                                <Printer className="w-4 h-4" /> Bulk Print All
                            </button>
                        </div>
                    </div>

                    {!slug || qrUrls.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 bg-gray-50/50 rounded-xl border border-dashed border-gray-200 p-6 text-center">
                            <QrCode className="w-12 h-12 mb-3 opacity-20" />
                            <p className="text-sm">Save your restaurant settings and total tables to generate QR links.</p>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                            {qrUrls.map(({ table, url }) => (
                                <div key={table} className="bg-white border border-gray-100 p-3 rounded-xl flex items-center justify-between shadow-sm hover:border-indigo-100 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 font-bold">
                                            {table}
                                        </div>
                                        <div className="overflow-hidden">
                                            <p className="text-sm font-medium text-gray-900">Table {table}</p>
                                            <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:text-blue-600 truncate block max-w-[200px] sm:max-w-[250px] flex items-center gap-1">
                                                <LinkIcon className="w-3 h-3 flex-shrink-0" />
                                                {url}
                                            </a>
                                        </div>
                                    </div>
                                     <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => handleRegenerateTableToken(table)}
                                            disabled={regeneratingTable === table}
                                            className="p-2 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-40"
                                            title="Regenerate Secure QR Token"
                                        >
                                            <RefreshCw className={`w-4 h-4 ${regeneratingTable === table ? "animate-spin" : ""}`} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                navigator.clipboard.writeText(url);
                                            }}
                                            className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                            title="Copy Link"
                                        >
                                            <LinkIcon className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setQrModalTable(table)}
                                            className="bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-semibold py-1.5 px-3 flex items-center gap-1.5 rounded-lg text-xs transition-colors"
                                        >
                                            <Printer className="w-3.5 h-3.5" /> Print QR
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Data Management Section */}
            <div className="mt-8 glass-panel p-6 rounded-2xl border-l-4 border-l-red-500">
                <h2 className="text-lg font-semibold text-gray-800 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-500" />
                    Data Management & Cleanup
                </h2>
                <p className="text-sm text-gray-500 mb-6">Use these tools for end-of-day resets or to clear test data. Actions here span across all tables.</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-red-50 border border-red-100 p-5 rounded-xl flex flex-col justify-between">
                        <div>
                            <h3 className="font-bold text-red-900 mb-1">End-of-Day Reset</h3>
                            <p className="text-xs text-red-700 mb-4">Archives all currently active orders and resolves any pending waiter/bill requests. Keeps history intact.</p>
                        </div>
                        <button
                            onClick={handleForceClearTables}
                            className="bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm flex items-center justify-center gap-2 text-sm"
                        >
                            <LayoutGrid className="w-4 h-4" /> Force Clear All Active Tables
                        </button>
                    </div>

                    <div className="bg-gray-900 border border-black p-5 rounded-xl flex flex-col justify-between">
                        <div>
                            <h3 className="font-bold text-white mb-1">Wipe All Test Data</h3>
                            <p className="text-xs text-gray-400 mb-4">PERMANENTLY DELETES every single order ever made (including history) for this restaurant. Cannot be undone.</p>
                        </div>
                        <button
                            onClick={handleWipeTestOrders}
                            className="bg-red-500 hover:bg-red-600 text-white font-bold py-2.5 px-4 rounded-lg transition-colors shadow-sm flex items-center justify-center gap-2 text-sm uppercase tracking-wide"
                        >
                            <Trash2 className="w-4 h-4" /> Delete All Orders
                        </button>
                    </div>
                </div>
            </div>

            {/* ─── Hidden Bulk Render Container ─── */}
            <div className="absolute top-[-9999px] left-[-9999px] flex flex-wrap gap-10 opacity-0 pointer-events-none" id="bulk-qr-container">
                {qrUrls.map(({table, url}) => (
                    <div key={table} id={`qr-frame-${table}`} className="w-[350px] p-8 flex flex-col items-center justify-between rounded-3xl min-h-[500px]" style={{ fontFamily: "system-ui, sans-serif", backgroundColor: "#ffffff" }}>
                        <div className="text-center mb-6 w-full pb-5" style={{ borderBottom: "2px dashed #e5e7eb" }}>
                            <h1 className="text-2xl font-black tracking-tight uppercase leading-none" style={{ color: "#111827" }}>{restaurantName || "RESTAURANT"}</h1>
                            <p className="text-sm font-bold mt-2 tracking-widest" style={{ color: "#9ca3af" }}>ORDER & PAY</p>
                        </div>
                        <div className="p-3 rounded-2xl mb-6" style={{ backgroundColor: "#ffffff", border: "2px solid #f3f4f6" }}>
                            <QRCodeSVG value={url} size={200} level="H" includeMargin={true} />
                        </div>
                        <div className="text-center mt-auto w-full pt-6">
                            <p className="text-xl font-black tracking-widest mb-2" style={{ color: "#1f2937" }}>TABLE <span className="text-3xl" style={{ color: "#4f46e5" }}>{table}</span></p>
                            <div className="text-xs font-black py-2.5 px-6 rounded-full mt-2 inline-block tracking-widest uppercase" style={{ backgroundColor: "#000000", color: "#ffffff" }}>
                                SCAN TO ORDER
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* ─── QR Single Table Modal ─── */}
            {qrModalTable && (
                <div className="fixed inset-0 z-50 flex flex-col justify-center items-center bg-gray-900/60 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="relative flex justify-center w-full max-w-sm shrink-0 mb-6">
                        {/* Printable Frame Area */}
                        <div id="printable-qr-frame" className="w-[350px] p-8 flex flex-col items-center justify-between rounded-3xl min-h-[500px]" style={{ fontFamily: "system-ui, sans-serif", backgroundColor: "#ffffff" }}>
                            {/* Header */}
                            <div className="text-center mb-6 w-full pb-5" style={{ borderBottom: "2px dashed #e5e7eb" }}>
                                <h1 className="text-2xl font-black tracking-tight uppercase leading-none" style={{ color: "#111827" }}>{restaurantName || "RESTAURANT"}</h1>
                                <p className="text-sm font-bold mt-2 tracking-widest" style={{ color: "#9ca3af" }}>ORDER & PAY</p>
                            </div>
                            
                            {/* QR SVG */}
                            <div className="p-3 rounded-2xl mb-6 relative group" style={{ backgroundColor: "#ffffff", border: "2px solid #f3f4f6" }}>
                                <QRCodeSVG 
                                    value={qrUrls.find(q => q.table === qrModalTable)?.url} 
                                    size={200} 
                                    level="H" 
                                    includeMargin={true} 
                                />
                            </div>
                            
                            {/* Footer */}
                            <div className="text-center mt-auto w-full pt-6">
                                <p className="text-xl font-black tracking-widest mb-2" style={{ color: "#1f2937" }}>TABLE <span className="text-3xl" style={{ color: "#4f46e5" }}>{qrModalTable}</span></p>
                                <div className="text-xs font-black py-2.5 px-6 rounded-full mt-2 inline-block tracking-widest uppercase" style={{ backgroundColor: "#000000", color: "#ffffff" }}>
                                    SCAN TO ORDER
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Modal Controls Container */}
                    <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden mt-4 shrink-0 relative animate-slide-up">
                        <button onClick={() => setQrModalTable(null)} className="absolute top-4 right-4 p-2 bg-gray-100 text-gray-500 rounded-full hover:bg-gray-200 transition-colors z-10"><X className="w-4 h-4" /></button>
                        
                        <div className="p-6">
                            <h3 className="text-lg font-bold text-gray-900 mb-4">Export Options</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                                <button
                                    onClick={handleDownloadJPG}
                                    disabled={isGeneratingPdf}
                                    className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-gray-100 hover:border-indigo-500 hover:bg-indigo-50 transition-all font-semibold text-gray-700 disabled:opacity-50"
                                >
                                    <Download className="w-6 h-6 mb-2 text-indigo-500" />
                                    Download JPG
                                </button>
                                <button
                                    onClick={handleDownloadPDF}
                                    disabled={isGeneratingPdf}
                                    className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-gray-100 hover:border-red-500 hover:bg-red-50 transition-all font-semibold text-gray-700 disabled:opacity-50"
                                >
                                    <Printer className="w-6 h-6 mb-2 text-red-500" />
                                    Print as PDF
                                </button>
                            </div>

                            {/* Premium Branding Upsell Box */}
                            <div className="mt-4 border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl p-5 shadow-inner">
                                <h4 className="text-sm font-black text-amber-900 mb-2 uppercase tracking-wide flex items-center gap-2">
                                    <span className="text-xl">✨</span> Upgrade Your Experience
                                </h4>
                                <p className="text-xs text-amber-800/80 font-medium mb-4 leading-relaxed">
                                    Need a custom brand-matched design? We create premium acrylic NFC+QR stands perfectly tailored to your restaurant's aesthetic.
                                </p>
                                <a 
                                    href={`https://wa.me/917498183055?text=Hi%20ScanDine%20Team%2C%20I%20want%20a%20premium%20branded%20QR%20stand%20for%20my%20restaurant%20${encodeURIComponent(restaurantName)}.%20Please%20share%20the%20details.`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/30 text-sm font-bold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5"
                                >
                                    <MessageCircle className="w-4 h-4 text-white" /> Request Personalised Design
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
