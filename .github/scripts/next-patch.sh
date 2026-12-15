set -euo pipefail

minimum=${1:-}
if [[ -z "$minimum" ]]; then
  git fetch origin main
  minimum=$(git show FETCH_HEAD:packages/t-rex-ui/package.json | node -p "JSON.parse(require('fs').readFileSync(0)).version")
fi

for attempt in {1..21}; do
  latest=$(npm view @swmansion/t-rex-ui version --prefer-online)
  if [[ ! "$latest" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ || ! "$minimum" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Expected stable versions, got npm=$latest and minimum=$minimum" >&2
    exit 1
  fi
  if printf '%s\n' "$minimum" "$latest" | sort -V -C; then
    IFS=. read -r major minor patch <<< "$latest"
    echo "version=$major.$minor.$((patch + 1))" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  if (( attempt == 21 )); then
    echo "Timed out waiting for npm to reach $minimum (latest is $latest)" >&2
    exit 1
  fi
  echo "npm reports $latest, waiting for $minimum"
  sleep 15
done
