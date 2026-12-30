#!/bin/zsh
# Double-click to open the prep page.
cd "${0:A:h}" || exit 1
export PATH="$PWD/.tools/node/bin:$PATH"
(for i in {1..40}; do curl -s -o /dev/null http://localhost:4321/ && open http://localhost:4321 && break; sleep 0.25; done) &
exec npm run --silent prep
