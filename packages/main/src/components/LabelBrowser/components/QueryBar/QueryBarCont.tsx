import React from "react";
import { useSelector } from "react-redux";
import { QueryBarContainer } from "../styled";
import QueryEditor from "@ui/plugins/queryeditor";
import HistoryButton from "../Buttons/HistoryButton";
import ShowLogsButton from "../Buttons/ShowLogsButton";

type QueryBarContProps = {
    //booleans
    isTabletOrMobile: boolean;
    isBuilder: boolean;
    isSplit: boolean;
    loading: boolean;
    queryValid: boolean;

    //data
    dataSourceType: string;
    expr: string;
    queryValue: any;
    queryHistory: any;
    labels: any;

    //handlers
    handleQueryChange: (e: any) => void;
    handleInputKeyDown: (e: any) => void;
    handleHistoryClick: (e: any) => void;

    //events
    onSubmit: (e: any) => void;
    onSubmitRate: (e: any) => void;
};

const QueryBarCont: React.FC<QueryBarContProps> = (props) => {
    const {
        isTabletOrMobile,
        isBuilder,
        dataSourceType,
        handleQueryChange,
        expr,
        queryValue,
        handleInputKeyDown,
        queryHistory,
        handleHistoryClick,
        queryValid,
        onSubmit,
        onSubmitRate,
        loading,
    } = props;
    const isSplit = useSelector((store: any) => store.isSplit);
    const dType = (type: string) => dataSourceType === type;

    const buttonsHidden = () =>
        !isSplit && dataSourceType !== "flux" && dataSourceType !== "traces";

    return (
        <QueryBarContainer>
            {/* no label browser for logs: its picks pile up and "clear" leaves an
                empty {} query. The quick-filter pills under the query do this instead. */}

            {(dataSourceType !== "logs" || !isBuilder) &&
                dataSourceType !== "metrics" && (
                    <QueryEditor
                        onQueryChange={handleQueryChange}
                        defaultValue={expr || ""}
                        value={queryValue} // queryValue should change and or update on datasource change
                        onKeyDown={handleInputKeyDown}
                    />
                )}

            {buttonsHidden() &&
                dataSourceType === "logs" &&
                !isBuilder &&
                !isTabletOrMobile && (
                    <>
                        <HistoryButton
                            queryLength={queryHistory.length}
                            handleHistoryClick={handleHistoryClick}
                        />
                        {/* no "Show Logs Rate" (the Logs Volume histogram shows the rate) */}
                        <ShowLogsButton
                            disabled={!queryValid}
                            onClick={onSubmit}
                            isMobile={false}
                            loading={loading || false}
                        />
                    </>
                )}
            {(dataSourceType === "traces" || dataSourceType === "metrics") && (
                <>
                    <ShowLogsButton
                        disabled={!queryValid}
                        onClick={onSubmit}
                        isMobile={false}
                        loading={loading || false}
                    />
                </>
            )}
        </QueryBarContainer>
    );
};

export default QueryBarCont;
