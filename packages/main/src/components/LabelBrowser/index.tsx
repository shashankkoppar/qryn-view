import { useMemo } from "react";
import { useSelector } from "react-redux";
import { Stats } from "../Stats/Stats";
import QueryBar from "./components/QueryBar";

export type LabelBrowserProps = {
    data: any; // current query
    queries: any; // qyeries list 
    name: string; // panel name 
    launchQuery: string; 
    width: number;
};

const LabelBrowser: React.FC<LabelBrowserProps> = (props) => {

    const {
        data: { dataSourceType, isShowStats, isBuilder },
        launchQuery,
    } = props;

    const isEmbed = useSelector((store: any) => store.isEmbed);

    // no label browser (ValuesList) for logs: its picks pile up and "clear"
    // leaves an empty {} query. The quick-filter pills under the query do this
    // instead (QueryBar/QuickFilters.tsx); old links with the browser open stay closed.
    const valuesListRenderer = (..._args: any[]) => null;

    const statsRenderer = (isShowStats: boolean, isLabelBrowser: boolean) => {
        return isShowStats && isLabelBrowser && <Stats {...props} />;
    };

    const isLabelBrowser = useMemo(() => {
        return !isBuilder;
    }, [isBuilder]);

    return (
        <div style={{ margin: "3px 0px" }}>
            <QueryBar {...props} launchQuery={launchQuery} />
            {valuesListRenderer(isEmbed, dataSourceType, isBuilder)}
            {statsRenderer(isShowStats, isLabelBrowser)}
        </div>
    );
};

export default LabelBrowser;
