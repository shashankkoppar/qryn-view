import { useState, useEffect, useMemo } from "react";
import { LogsWrapper } from "./LogsWrapper";
import { RowsCont } from "./styled";
import { ColumnHeader, chipColumnWidth } from "./KibanaRow";

/**
 * Returns the logs rows
 * @props {messages, actualQuery}
 *
 */

export const LogRows = (props: any) => {
    const { actualQuery }: any = props;
    const { dataSourceId }: any = actualQuery;
    const [messages, setMessages] = useState(props.messages);

    const toggleItemActive = (index: any) => {
        setMessages((prevState: any) => {
            const message = prevState[index];
            const messages = prevState.concat();
            messages[index] = {
                ...message,
                showLabels: !message.showLabels,
            };

            return messages;
        });
    };

    // keep expanded rows open when more rows are appended (endless scroll)
    useEffect(() => {
        setMessages((prev: any[]) => {
            const open = new Set((prev || []).filter((m: any) => m?.showLabels).map((m: any) => m.id));
            if (!open.size) return props.messages;
            return (props.messages || []).map((m: any) => (open.has(m.id) ? { ...m, showLabels: true } : m));
        });
    }, [props.messages]);

    // container column as wide as the longest container name in these rows
    const chipW = useMemo(() => chipColumnWidth(messages), [messages]);

    return (
        <RowsCont data-qv-loglist="" style={{ ["--chip-w" as any]: `${chipW}px` }}>
            {props.header}
            {props.columns?.length > 0 && (
                <ColumnHeader columns={props.columns} isShowTs={!!actualQuery?.isShowTs} onRemove={props.onToggleColumn} />
            )}
            <LogsWrapper
                {...props}
                dataSourceId={dataSourceId}
                actQuery={actualQuery}
                items={messages}
                toggleItemActive={toggleItemActive}
            />
            {props.footer}
        </RowsCont>
    );
};
