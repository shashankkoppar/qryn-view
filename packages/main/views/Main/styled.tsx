import styled from "@emotion/styled";


export const MainContainer = styled.div`
    position: absolute;
    display: flex;
    flex-direction: column;
    height: inherit;
    width: 100%;
    flex: 1;

    background-color: ${({ theme }: any) => theme.background} !important;
    &::-webkit-scrollbar-corner {
        background: transparent;
    }
    &::-webkit-scrollbar-thumb {
        border-radius: 5px;
        background: ${({ theme }: any) => theme.alphaPlusNeutral} !important;
    }
    .panels-container {
        display: flex;
        background: ${({ theme }: any) => theme.shadow};
        height: calc(100vh - 45px);
    }
    /* page scroll for a single panel with log rows. Every box between the
       panel area and the rows grows with its content instead of having its own
       fixed height and scrollbar; the field list stays in view on the left. */
    .panels-container[data-qv-scroll]:has([data-qv-loglist]) {
        overflow-y: auto;
        overflow-x: hidden;
        align-items: flex-start;
    }
    .panels-container[data-qv-scroll] :has([data-qv-loglist]) {
        height: auto !important;
        max-height: none !important;
        min-height: 0;
        /* clip, not hidden: hidden/auto on one axis makes a scroll box, which
           would stop the field list sticking */
        overflow-x: clip !important;
        overflow-y: visible !important;
    }
    .panels-container[data-qv-scroll] [data-qv-loglist] {
        height: auto !important;
        overflow-y: visible !important;
    }
    .panels-container[data-qv-scroll] [data-qv-sidebar] {
        position: sticky;
        top: 0;
        align-self: flex-start;
        max-height: calc(100vh - 45px);
        overflow-y: auto;
    }
`;
