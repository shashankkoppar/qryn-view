import { useMemo, useRef, useEffect, useState } from "react";
import { IconSelect } from "./DataSourceSelectOption";

interface Props {
    value:any;
    onChange: (e:any) => void;
    opts:any;
    extValue:any;
    label:any;
}

// only logs is offered here; the other types say "not available" instead of switching
export const AVAILABLE_TYPES = ["logs"];

export const DataSourceSelect = (props: Props) => {
    const { onChange, opts, extValue } = props;
    const selectRef: any = useRef(null);
    const [selected, setSelected] = useState<any>(extValue);
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        if (extValue !== "") setSelected(extValue);
    }, [extValue]);

    useEffect(() => {
        if (!notice) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setNotice(null); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [notice]);

    const customFormattedSelect = useMemo(() => {
        return (opts || []).map((k: any) => ({
            value: k?.value,
            label: k?.name,
            icon: k?.icon,
            type: k?.type,
            unavailable: !AVAILABLE_TYPES.includes(k?.type),
        }));
    }, [opts]);

    const current = customFormattedSelect.find((o: any) => o.value === selected) || null;

    const customSelectChange = (e: any) => {
        if (e?.unavailable) {
            setNotice(e.label);
            return;
        }
        setSelected(e?.value);
        onChange({ target: { value: e?.value } });
    };

    if (opts) {
        return (
            <>
                <IconSelect
                    ref={selectRef}
                    defaultValue={extValue}
                    value={current}
                    options={customFormattedSelect}
                    onSelectChange={customSelectChange}
                />
                {notice && (
                    <div className="qv-na-backdrop" data-testid="ds-unavailable" onMouseDown={() => setNotice(null)}
                        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.35)", zIndex: 10000,
                            display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div role="dialog" aria-label="Not available" onMouseDown={(e) => e.stopPropagation()}
                            style={{ background: "#fff", color: "#1a1c21", borderRadius: 8, padding: "20px 24px",
                                width: 360, boxShadow: "0 12px 32px rgba(0,0,0,.25)", fontSize: 14, lineHeight: 1.5 }}>
                            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{notice} is not available yet</div>
                            <div style={{ color: "#555" }}>
                                This log viewer only supports <b>Logs</b> for now. Keep using Logs, and look out for more data types later.
                            </div>
                            <div style={{ textAlign: "right", marginTop: 16 }}>
                                <button autoFocus onClick={() => setNotice(null)}
                                    style={{ background: "#0077cc", color: "#fff", border: 0, borderRadius: 4,
                                        padding: "6px 16px", cursor: "pointer", fontSize: 14 }}>OK</button>
                            </div>
                        </div>
                    </div>
                )}
            </>
        );
    }
    return null;
};
