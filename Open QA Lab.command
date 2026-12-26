#!/bin/zsh
cd "$(dirname "$0")"
curl -s -o /dev/null localhost:4173 || { node server.mjs & sleep 1; }
open http://localhost:4173
wait
