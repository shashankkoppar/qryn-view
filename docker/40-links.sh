#!/bin/sh
# Start the short-link / saved-search service in the background, next to nginx.
# Set LINKS_UPSTREAM to another address to run it elsewhere instead.
case "${LINKS_UPSTREAM}" in
http://127.0.0.1:*|http://localhost:*)
    LINKS_ADDR="127.0.0.1:${LINKS_UPSTREAM##*:}" /usr/local/bin/qryn-view-links &
    ;;
esac
