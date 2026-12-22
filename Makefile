# Website infrastructure shortcuts
# Run `make help` to see available commands.

.DEFAULT_GOAL := help
.PHONY: help setup build up down restart ps logs logs-backend logs-db logs-nginx \
        shell-backend shell-db test test-level test-front exam exam-ai test-api migrate migration ssl-dev up-prod down-prod logs-prod clean

COMPOSE := docker compose

help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

setup: ## Create .env from .env.example if it does not exist
	@test -f .env || cp .env.example .env
	@echo "Check .env and replace the sample database password before starting."

build: ## Build or rebuild service images
	$(COMPOSE) build

up: ssl-dev ## Build and start development services with HTTPS
	$(COMPOSE) up --build -d

down: ## Stop and remove containers (keeps database volume)
	$(COMPOSE) down

restart: ## Restart services
	$(COMPOSE) restart

ps: ## Show service status
	$(COMPOSE) ps

logs: ## Follow logs from all services
	$(COMPOSE) logs -f

logs-backend: ## Follow FastAPI logs
	$(COMPOSE) logs -f backend

logs-db: ## Follow PostgreSQL logs
	$(COMPOSE) logs -f db

logs-nginx: ## Follow Nginx logs
	$(COMPOSE) logs -f nginx

shell-backend: ## Open a shell in the backend container
	$(COMPOSE) exec backend sh

shell-db: ## Open PostgreSQL interactive terminal (psql)
	$(COMPOSE) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

TEST_RUN := $(COMPOSE) run --rm --no-deps backend sh -c

test: ## Run the Bouch3ayb backend tests (user part: see CLAUDE.md)
	@$(TEST_RUN) "pip install -q --root-user-action=ignore -r requirements-dev.txt && pytest tests/bouch3ayb -p no:cacheprovider"

test-level: ## Run one test level (usage: make test-level level=easy|medium|hard)
	@test -n "$(level)" || (echo 'Usage: make test-level level=easy'; exit 1)
	@$(TEST_RUN) "pip install -q --root-user-action=ignore -r requirements-dev.txt && pytest tests/bouch3ayb -p no:cacheprovider -m $(level)"

test-front: ## Run the Angular tests, *.test.ts (first run installs the packages)
	@docker run --rm -u $$(id -u):$$(id -g) -e HOME=/tmp -e CI=1 -v "$(CURDIR)/frontend":/app -w /app node:22-alpine \
		sh -c "[ -d node_modules/vitest ] && [ -d node_modules/leaflet ] || npm ci --no-audit --no-fund; npx ng test --no-watch --no-progress"

exam: ## Score Bouch3ayb on 30 questions it was not tuned on
	@$(TEST_RUN) "python evals/chat_exam.py"

exam-ai: ## Same 30 questions with Gemini (2 minutes, uses free Gemini calls)
	@$(TEST_RUN) "python evals/chat_exam.py --ai"

test-api: ## Check the API and database health through local HTTPS
	@curl --insecure --fail --show-error https://localhost:$${HTTPS_PORT:-8443}/api/health

migration: ## Create an Alembic migration (usage: make migration message="describe change")
	@test -n "$(message)" || (echo 'Usage: make migration message="describe change"'; exit 1)
	$(COMPOSE) exec backend alembic revision --autogenerate -m "$(message)"

migrate: ## Apply Alembic migrations
	$(COMPOSE) exec backend alembic upgrade head

clean: ## Remove containers AND the PostgreSQL volume (DELETES DATABASE DATA)
	@echo "WARNING: this permanently deletes the local PostgreSQL volume."
	@printf "Type DELETE to continue: "; read answer; test "$$answer" = "DELETE"
	$(COMPOSE) down -v


ssl-dev: ## Generate a self-signed localhost certificate for development
	@mkdir -p nginx/certs
	@if [ ! -f nginx/certs/dev.crt ] || [ ! -f nginx/certs/dev.key ]; then \
		openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
			-keyout nginx/certs/dev.key -out nginx/certs/dev.crt \
			-subj "/CN=localhost" \
			-addext "subjectAltName=DNS:localhost,IP:127.0.0.1"; \
		chmod 600 nginx/certs/dev.key; \
		echo "Created self-signed localhost certificate."; \
	else echo "Development certificate already exists."; fi

up-prod: ## Build and start production mode (requires .env.production and trusted certs)
	@test -f .env.production || (echo "Create .env.production first (see README.md)."; exit 1)
	@cert_dir=$$(grep '^TLS_CERT_DIR=' .env.production | cut -d= -f2-); cert_dir=$${cert_dir:-./certs}; \
		test -f "$$cert_dir/fullchain.pem" || (echo "Missing $$cert_dir/fullchain.pem."; exit 1); \
		test -f "$$cert_dir/privkey.pem" || (echo "Missing $$cert_dir/privkey.pem."; exit 1)
	docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml up --build -d

down-prod: ## Stop production-mode services
	docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml down

logs-prod: ## Follow production-mode logs
	docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml logs -f
