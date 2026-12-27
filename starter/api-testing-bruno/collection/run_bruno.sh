#!/usr/bin/env bash
# Run every test case once and write HTML, JUnit and JSON reports to ./reports.
# Usage: ./run_bruno.sh [env-name]   (default: dev)
# Reports can include request headers (tokens). Keep reports/ git-ignored.
set -u
cd "$(dirname "$0")"
mkdir -p reports
bru run -r --env "${1:-dev}" \
  --reporter-html reports/report.html \
  --reporter-junit reports/junit.xml \
  --reporter-json reports/report.json
