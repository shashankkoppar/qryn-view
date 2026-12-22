import { useState } from "react";


import { css, cx } from "@emotion/css";
import { Tooltip } from "@mui/material";
import useTheme from "@ui/theme/useTheme"
import sanitizeWithSigns from "@ui/helpers/sanitizeWithSigns";

export const QueryTitleStyles = (theme: any) => css`
    margin-left: 20px;
    font-family: monospace;
    font-size: 12px;
    text-overflow: ellipsis;
    overflow: hidden;
    max-width: 100px;
    color: ${theme.contrast};
    background: transparent;
    border: none;
    outline: none;
`;

// show "Query", "Query 2", ... instead of the internal panel ids (L-A, L-B,
// R-A, ...). A name the user typed (click to rename) is shown as it is.
export function queryTitle(idRef: string = ""): string {
    const m = /^[LR]-([A-Z])$/.exec(idRef);
    if (!m) return idRef;
    const n = m[1].charCodeAt(0) - 64;
    return n === 1 ? "Query" : `Query ${n}`;
}

export function QueryId(props: any) {
    const [isEditing, setIsEditing] = useState(false);
    const [idText, setIdText] = useState(queryTitle(props.idRef));

    const theme = useTheme();
    function onIdTextChange(e: any) {
        e.preventDefault();
        const txt = e.target.value;
        setIdText(txt);
    }

    function closeInput() {
        props.onIdRefUpdate(idText);
        setIsEditing(false);
    }

    function handleKeydown(e: any) {
        if (e.key === "Enter") {
            props.onIdRefUpdate(idText);
            setIsEditing(false);
        }
    }

    if (isEditing === true) {
        return (
            <>
                <Tooltip title={idText}>
                    <input
                        className={cx(QueryTitleStyles(theme))}
                        value={sanitizeWithSigns(idText)}
                        placeholder={idText}
                        onChange={onIdTextChange}
                        onKeyDown={handleKeydown}
                        onBlur={closeInput}
                    />
                </Tooltip>
            </>
        );
    } else {
        return (
            <>
                {" "}
                <Tooltip title="Click to rename">
                    <p
                        className={cx(QueryTitleStyles(theme))}
                        onClick={() => setIsEditing(true)}
                    >
                        {idText}
                    </p>
                </Tooltip>
            </>
        );
    }
}
