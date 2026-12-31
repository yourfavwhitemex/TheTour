#!/bin/bash
cd "$(dirname "$0")/../.."; node tests/e2e/server.ts > /tmp/srv.log 2>&1 & S=$!
for i in $(seq 30); do grep -q ready /tmp/srv.log && break; sleep .5; done
python3 tests/e2e/phones.py; R=$?; kill $S; exit $R
