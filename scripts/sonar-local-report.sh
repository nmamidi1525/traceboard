#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Local SonarQube scan + export Quality Gate + open issues for sharing / fixing.
#
# Prerequisites:
#   - sonar-scanner on PATH (e.g. brew install sonar-scanner)
#   - python3 (for SUMMARY.txt; JSON dumps are always written)
#
# Usage (from repo root):
#   export SONAR_HOST_URL="https://sonar.example.com"
#   export SONAR_TOKEN="sqp_..."   # user token from SonarQube
#   pnpm sonar:local-report
#
# Optional:
#   SKIP_TESTS=1   — skip pnpm test:coverage (use existing coverage/lcov.info)
#   SONAR_BRANCH=main — if Sonar uses branch analysis and auto-detect fails
#   SONAR_PROJECT_KEY=my-key — override sonar.projectKey (defaults to sonar-project.properties)
#
# Outputs under .sonar-local-report/:
#   quality-gate.json   — API qualitygates/project_status
#   issues.json         — API issues/search (up to 500 open issues)
#   ce-task.json        — last Compute Engine task payload (debug)
#   SUMMARY.txt         — short human-readable list (easy to paste into chat)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

SONAR_HOST_URL="${SONAR_HOST_URL%/}"

if [[ -z "${SONAR_TOKEN:-}" || -z "${SONAR_HOST_URL:-}" ]]; then
  echo "Set SONAR_TOKEN and SONAR_HOST_URL (see script header)." >&2
  exit 1
fi

if ! command -v sonar-scanner >/dev/null 2>&1; then
  echo "sonar-scanner not found. Install e.g.: brew install sonar-scanner" >&2
  exit 1
fi

REPORT_DIR="$ROOT/.sonar-local-report"
mkdir -p "$REPORT_DIR"

if [[ "${SKIP_TESTS:-}" != "1" ]]; then
  pnpm test:coverage
else
  echo "SKIP_TESTS=1 — using existing coverage/lcov.info (if any)"
fi

export SONAR_HOST_URL

# Avoid empty-array + set -u (macOS Bash): "${arr[@]}" can be "unbound" when empty.
if [[ -n "${SONAR_PROJECT_KEY:-}" ]]; then
  echo "Using SONAR_PROJECT_KEY override: ${SONAR_PROJECT_KEY}"
  sonar-scanner -Dsonar.projectKey="${SONAR_PROJECT_KEY}"
else
  sonar-scanner
fi

TASK_FILE="$ROOT/.scannerwork/report-task.txt"
if [[ ! -f "$TASK_FILE" ]]; then
  echo "Missing $TASK_FILE — sonar-scanner did not write scanner metadata." >&2
  exit 1
fi

cp -f "$TASK_FILE" "$REPORT_DIR/report-task.txt"

project_key=
ce_task_url=
branch="${SONAR_BRANCH:-}"

while IFS= read -r line || [[ -n "${line}" ]]; do
  [[ -z "${line}" ]] && continue
  key="${line%%=*}"
  val="${line#*=}"
  case "$key" in
    projectKey) project_key="$val" ;;
    ceTaskUrl) ce_task_url="$val" ;;
    branch) [[ -z "${SONAR_BRANCH:-}" ]] && branch="$val" ;;
    branchName) [[ -z "${SONAR_BRANCH:-}" && -z "${branch}" ]] && branch="$val" ;;
  esac
done < "$TASK_FILE"

if [[ -z "${project_key}" || -z "${ce_task_url}" ]]; then
  echo "Could not parse projectKey or ceTaskUrl from report-task.txt" >&2
  exit 1
fi

echo "Project: ${project_key}  branch: ${branch:-<default>}  polling CE task..."

AUTH=(-sS -u "${SONAR_TOKEN}:")

poll_ce() {
  local attempt status
  for attempt in $(seq 1 150); do
    local body
    body="$(curl "${AUTH[@]}" "${ce_task_url}")" || {
      echo "curl failed for CE task URL" >&2
      exit 1
    }
    echo "${body}" >"$REPORT_DIR/ce-task.json"
    status="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["task"]["status"])' <<<"${body}")"
    case "${status}" in
      SUCCESS) return 0 ;;
      FAILED | CANCELED)
        echo "Sonar Compute Engine task ended with: ${status} (see .sonar-local-report/ce-task.json)" >&2
        exit 1
        ;;
      *) sleep 2 ;;
    esac
  done
  echo "Timeout waiting for Sonar analysis (CE task)." >&2
  exit 1
}

poll_ce

qparams="projectKey=$(python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))' "${project_key}")"
if [[ -n "${branch}" ]]; then
  qparams+="&branch=$(python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))' "${branch}")"
fi

curl "${AUTH[@]}" "${SONAR_HOST_URL}/api/qualitygates/project_status?${qparams}" \
  -o "$REPORT_DIR/quality-gate.json"

# SonarQube 26+ only allows additionalFields in: _all, comments, languages, rules, …
issues_params="componentKeys=$(python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))' "${project_key}")&resolved=false&ps=500&additionalFields=rules,comments"
if [[ -n "${branch}" ]]; then
  issues_params+="&branch=$(python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))' "${branch}")"
fi

curl "${AUTH[@]}" "${SONAR_HOST_URL}/api/issues/search?${issues_params}" \
  -o "$REPORT_DIR/issues.json"

python3 - "$REPORT_DIR" <<'PY'
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1])
lines: list[str] = []

qg = json.loads((root / "quality-gate.json").read_text(encoding="utf-8"))
ps = qg.get("projectStatus") or {}
lines.append(f"Quality Gate: {ps.get('status', '?')}")
lines.append("")

conds = ps.get("conditions") or []
failed = [c for c in conds if c.get("status") not in ("OK", None)]
if not failed:
    lines.append("All quality gate conditions reported OK (or none returned).")
else:
    lines.append("Failed / not-OK conditions:")
    for c in failed:
        lines.append(
            f"  - {c.get('metricKey')}: status={c.get('status')} "
            f"actual={c.get('actualValue')} errorThreshold={c.get('errorThreshold')} "
            f"warningThreshold={c.get('warningThreshold')}"
        )

lines.append("")
issues_doc = json.loads((root / "issues.json").read_text(encoding="utf-8"))
if issues_doc.get("errors"):
    lines.append(f"Issues API errors: {issues_doc['errors']}")
    lines.append("(Fix scripts/sonar-local-report.sh or check Sonar version / parameters.)")
    items = []
    total = 0
else:
    total = issues_doc.get("total", 0)
    items = issues_doc.get("issues") or []
lines.append(f"Open issues (this page): {len(items)} of {total} total")
lines.append("")

for i in items[:200]:
    comp = i.get("component", "")
    short = comp.split(":")[-1] if ":" in comp else comp
    rule = i.get("rule", "")
    msg = (i.get("message") or "").replace("\n", " ")
    lines.append(f"  [{i.get('severity')}/{i.get('type')}] {short}:{i.get('line', '?')}")
    lines.append(f"      {msg}")
    lines.append(f"      rule: {rule}")
    lines.append("")

(root / "SUMMARY.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Wrote {root / 'SUMMARY.txt'}")
print(f"Full JSON: {root / 'quality-gate.json'}, {root / 'issues.json'}")
PY

echo ""
echo "Done. Share the contents of .sonar-local-report/SUMMARY.txt (and JSON if needed)."
