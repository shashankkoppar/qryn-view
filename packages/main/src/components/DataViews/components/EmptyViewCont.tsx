import { ThemeProvider } from "@emotion/react";
import { EmptyViewContainer } from "../styled";
import useTheme from "@ui/theme/useTheme";
import { NoResults } from "./NoResults";

export default function EmptyViewCont(props: any) {
    const theme = useTheme();
    const { loading, actualQuery } = props;
    // a logs query that ran and found nothing: say so and suggest wider ranges
    const ran = actualQuery?.dataSourceType === "logs" && actualQuery?.expr && props.total !== undefined;
    if (!loading && ran) {
        return (
            <ThemeProvider theme={theme}>
                <NoResults actualQuery={actualQuery} />
            </ThemeProvider>
        );
    }
    if (!loading) {
        return (
            <ThemeProvider theme={theme}>
                <EmptyViewContainer>
                    {
                        "Please adjust search parameters and click on ‘Show Results’ button"
                    }
                </EmptyViewContainer>
            </ThemeProvider>
        );
    }
    return null;
}
