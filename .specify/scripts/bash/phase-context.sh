#!/usr/bin/env bash
# Resolve the repository's two existing Spec Kit document sets without writing state.
# Usage: phase-context.sh 1|2 [--json]

set -euo pipefail

SCRIPT_DIR="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/common.sh"

usage() {
    echo "Usage: phase-context.sh 1|2 [--json]" >&2
}

phase="${1:-}"
if [[ "$phase" != "1" && "$phase" != "2" ]]; then
    usage
    exit 2
fi
if [[ $# -gt 2 ]] || { [[ $# -eq 2 ]] && [[ "$2" != "--json" ]]; }; then
    usage
    exit 2
fi

repo_root="$(get_repo_root)"
docs="$repo_root/.specify"
memory="$docs/memory"
if [[ "$phase" == "1" ]]; then
    spec="$memory/spec.md"
    plan="$memory/plan.md"
    tasks="$memory/tasks.md"
    model="$docs/data-model-fase1.md"
    research="$docs/research-fase1.md"
    quickstart="$docs/quickstart.md"
    contracts=("$memory/contracts/openapi-core.yaml")
else
    spec="$memory/spec2.md"
    plan="$memory/plan2.md"
    tasks="$memory/tasks2.md"
    model="$docs/data-model.md"
    research="$docs/research.md"
    quickstart="$docs/quickstart2.md"
    contracts=("$memory/contracts/openapi-core.yaml" "$memory/contracts/openapi-takeaway.yaml")
fi
constitution="$memory/constitution.md"

required=("$spec" "$plan" "$tasks" "$constitution" "$model" "$research" "$quickstart")
required+=("${contracts[@]}")
missing=()
for path in "${required[@]}"; do
    [[ -f "$path" ]] || missing+=("${path#"$repo_root"/}")
done
if [[ ! -d "$memory/contracts" ]]; then
    missing+=(".specify/memory/contracts/")
fi
if [[ ${#missing[@]} -gt 0 ]]; then
    printf 'ERROR: phase %s documentation is incomplete; missing:\n' "$phase" >&2
    printf '  - %s\n' "${missing[@]}" >&2
    exit 1
fi

contracts_json='['
for path in "${contracts[@]}"; do
    contracts_json+="\"$(json_escape "$path")\","
done
contracts_json="${contracts_json%,}]"

if [[ "${2:-}" == "--json" ]]; then
    printf '{"phase":"%s","feature_dir":"%s","spec":"%s","plan":"%s","tasks":"%s","constitution":"%s","contracts":%s,"data_model":"%s","research":"%s","quickstart":"%s","read_only":true}\n' \
        "$phase" "$(json_escape "$memory")" "$(json_escape "$spec")" \
        "$(json_escape "$plan")" "$(json_escape "$tasks")" \
        "$(json_escape "$constitution")" "$contracts_json" \
        "$(json_escape "$model")" "$(json_escape "$research")" \
        "$(json_escape "$quickstart")"
else
    printf 'Phase: %s\nFeature directory: %s\nSpec: %s\nPlan: %s\nTasks: %s\nConstitution: %s\nContracts: %s\nData model: %s\nResearch: %s\nQuickstart: %s\nRead-only: yes\n' \
        "$phase" "$memory" "$spec" "$plan" "$tasks" "$constitution" \
        "${contracts[*]}" "$model" "$research" "$quickstart"
fi
