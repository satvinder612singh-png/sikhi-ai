#!/usr/bin/env bash
# macOS/Linux equivalent of Start-Preview.cmd
cd "$(dirname "$0")" && exec node scripts/preview/start.cjs "$@"
