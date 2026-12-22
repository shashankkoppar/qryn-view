import { IRowProps } from "./types";
import { KibanaRow } from "./KibanaRow";
import { getSearch } from "../../../LabelBrowser/components/QueryBar/filterExpr";

/**
 *
 * @props {toggleItemActive, index, log, actQuery, isMobile}
 * @returns Log Line With log line tags options
 */

// rows are rendered Kibana Discover-style (KibanaRow). The expanded
// document lists labels and JSON fields with + / - filters that run at once.
export function Row(props: IRowProps) {
    const { toggleItemActive, index, log, actQuery, columns, onToggleColumn } = props;
    const { tags, timestamp, text, showLabels } = log;

    return (
        <KibanaRow
            text={text}
            tags={tags}
            timestamp={timestamp}
            open={!!showLabels}
            isShowTs={actQuery.isShowTs}
            onToggle={() => toggleItemActive(index)}
            panelId={actQuery.id}
            columns={columns || []}
            search={getSearch(actQuery.expr || "")}
            anchor={!!log.isAnchor}
            onToggleColumn={onToggleColumn}
        />
    );
}
