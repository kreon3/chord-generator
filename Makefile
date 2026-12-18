# Everyday commands. Run "make" or "make help" to see them.
-include .testserver
SERVER_CMD = $(if $(TEST_HOST),ssh $(TEST_HOST) '$(TEST_DIR)/current/scripts/testserver.sh $(TEST_DIR)',$(TEST_DIR)/current/scripts/testserver.sh $(TEST_DIR))

.PHONY: help dev test setup-test-server push server-status server-logs server-start server-stop server-restart

help:
	@echo "make dev                run the app locally at http://localhost:8001"
	@echo "make test               run the test suite"
	@echo "make setup-test-server  one-time: create the test server (TARGET=user@host:/path for a remote one)"
	@echo "make push               test, then push committed code to the test server (deploys it)"
	@echo "make server-status      is the test server running? which release?"
	@echo "make server-logs        last 50 lines of the test server log"
	@echo "make server-start | server-stop | server-restart"

dev:
	python3 app/server.py

test:
	python3 -m unittest discover -s tests -v

setup-test-server:
	bash scripts/setup-test-server.sh $(TARGET)

push:
	bash scripts/push.sh

server-status server-logs server-start server-stop server-restart:
	@test -n "$(TEST_DIR)" || { echo "No test server yet - run: make setup-test-server"; exit 1; }
	@$(SERVER_CMD) $(subst server-,,$@)
