import { useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";

/**
 * Legacy `/scan/:table_number?token=...` compatibility redirector.
 * Routes directly to `/:restaurant_slug/table/:tokenOrNumber` without requiring Firebase Auth.
 */
export default function ScanTable() {
    const { restaurant_slug, table_number } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    useEffect(() => {
        const token = searchParams.get("token");
        const targetParam = token || table_number;
        navigate(`/${restaurant_slug}/table/${targetParam}`, { replace: true });
    }, [restaurant_slug, table_number, navigate, searchParams]);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-slate-900 px-4">
            <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
            <p className="text-slate-300 text-sm">Opening your table menu…</p>
        </div>
    );
}
