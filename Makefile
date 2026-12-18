# Chord Generator — development tasks
# Requires: python3 (test server), node >= 18 (tests), curl (smoke test)

PORT ?= 8000
SMOKE_PORT ?= 8765
HOST ?= 127.0.0.1

.DEFAULT_GOAL := help
.PHONY: help serve open test smoke check

help: ## List available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  make %-8s %s\n", $$1, $$2}'

serve: ## Run a local test server at http://HOST:PORT (Ctrl+C to stop)
	@echo "Serving on http://$(HOST):$(PORT)/  (Ctrl+C to stop)"
	@python3 -m http.server $(PORT) --bind $(HOST)

open: ## Open the local test server in your browser (run `make serve` first)
	@python3 -m webbrowser "http://$(HOST):$(PORT)/"

test: ## Run unit tests for the chord theory engine
	@node --test tests/*.test.js

smoke: ## Start a throwaway server, check the app is served, then stop it
	@bash scripts/smoke-test.sh $(SMOKE_PORT)

check: test smoke ## Run all tests (use before pushing)
