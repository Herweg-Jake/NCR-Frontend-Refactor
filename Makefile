# =============================================================================
# NCR Platform Makefile
# =============================================================================
# Provides easy commands for development, testing, and deployment.
#
# Usage:
#   make help          - Show all available commands
#   make setup         - First-time setup (install dependencies)
#   make dev           - Start development environment
#   make test          - Run all tests
#   make build         - Build production images
#
# =============================================================================

.PHONY: help setup dev dev-up dev-down dev-logs test test-unit test-integration \
        test-e2e test-security lint format build build-backend build-frontend \
        deploy deploy-staging deploy-prod clean clean-all logs shell db-shell \
        redis-shell backup restore verify security-scan update-deps

# Default target
.DEFAULT_GOAL := help

# Colors for terminal output
BLUE := \033[0;34m
GREEN := \033[0;32m
YELLOW := \033[1;33m
RED := \033[0;31m
NC := \033[0m # No Color

# Project directories
PROJECT_ROOT := $(shell pwd)
BACKEND_DIR := $(PROJECT_ROOT)/backend
FRONTEND_DIR := $(PROJECT_ROOT)/frontend

# Docker compose files
COMPOSE_DEV := docker-compose.yml
COMPOSE_TEST := docker-compose.test.yml
COMPOSE_PROD := docker-compose.prod.yml

# =============================================================================
# Help
# =============================================================================

help: ## Show this help message
	@echo ""
	@echo "$(BLUE)NCR Platform - Development Commands$(NC)"
	@echo "======================================"
	@echo ""
	@echo "$(GREEN)Quick Start:$(NC)"
	@echo "  make setup     - First-time setup (creates .env files, installs deps)"
	@echo "  make dev       - Start development environment"
	@echo "  make test      - Run all tests"
	@echo ""
	@echo "$(GREEN)Available Commands:$(NC)"
	@awk 'BEGIN {FS = ":.*##"; } /^[a-zA-Z_-]+:.*?##/ { printf "  $(YELLOW)%-18s$(NC) %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@echo ""

# =============================================================================
# Setup
# =============================================================================

setup: ## First-time project setup
	@echo "$(BLUE)Setting up NCR Platform...$(NC)"
	@$(MAKE) _check-docker
	@$(MAKE) _setup-env
	@$(MAKE) _setup-backend
	@$(MAKE) _setup-frontend
	@echo ""
	@echo "$(GREEN)Setup complete!$(NC)"
	@echo ""
	@echo "Next steps:"
	@echo "  1. Review and update .env.docker with your settings"
	@echo "  2. Run 'make dev' to start the development environment"
	@echo ""

_check-docker:
	@echo "$(BLUE)Checking Docker...$(NC)"
	@command -v docker >/dev/null 2>&1 || { echo "$(RED)Error: Docker is not installed$(NC)"; exit 1; }
	@docker info >/dev/null 2>&1 || { echo "$(RED)Error: Docker daemon is not running$(NC)"; exit 1; }
	@echo "$(GREEN)✓ Docker is available$(NC)"

_setup-env:
	@echo "$(BLUE)Setting up environment files...$(NC)"
	@if [ ! -f .env.docker ]; then \
		cp .env.docker.example .env.docker 2>/dev/null || true; \
		echo "$(GREEN)✓ Created .env.docker from template$(NC)"; \
	else \
		echo "$(YELLOW)! .env.docker already exists, skipping$(NC)"; \
	fi
	@if [ ! -f backend/.env ]; then \
		cp backend/.env.example backend/.env 2>/dev/null || true; \
		echo "$(GREEN)✓ Created backend/.env from template$(NC)"; \
	else \
		echo "$(YELLOW)! backend/.env already exists, skipping$(NC)"; \
	fi

_setup-backend:
	@echo "$(BLUE)Setting up backend...$(NC)"
	@if command -v python3 >/dev/null 2>&1; then \
		cd $(BACKEND_DIR) && python3 -m pip install -r requirements.txt -q 2>/dev/null || true; \
		echo "$(GREEN)✓ Backend dependencies installed$(NC)"; \
	else \
		echo "$(YELLOW)! Python not found, skipping local install (will use Docker)$(NC)"; \
	fi

_setup-frontend:
	@echo "$(BLUE)Setting up frontend...$(NC)"
	@if command -v npm >/dev/null 2>&1; then \
		cd $(FRONTEND_DIR) && npm install --silent 2>/dev/null || true; \
		echo "$(GREEN)✓ Frontend dependencies installed$(NC)"; \
	else \
		echo "$(YELLOW)! npm not found, skipping local install$(NC)"; \
	fi

# =============================================================================
# Development
# =============================================================================

dev: dev-up ## Start development environment (alias for dev-up)

dev-up: ## Start all development services
	@echo "$(BLUE)Starting development environment...$(NC)"
	@docker compose -f $(COMPOSE_DEV) up -d
	@echo ""
	@echo "$(GREEN)Development environment started!$(NC)"
	@echo ""
	@echo "Services:"
	@echo "  Backend API:  http://localhost:8000"
	@echo "  API Docs:     http://localhost:8000/docs"
	@echo "  PostgreSQL:   localhost:5432"
	@echo "  Redis:        localhost:6379"
	@echo ""
	@echo "Run 'make dev-logs' to view logs"
	@echo "Run 'make dev-down' to stop services"

dev-down: ## Stop all development services
	@echo "$(BLUE)Stopping development environment...$(NC)"
	@docker compose -f $(COMPOSE_DEV) down
	@echo "$(GREEN)Development environment stopped$(NC)"

dev-restart: ## Restart development services
	@$(MAKE) dev-down
	@$(MAKE) dev-up

dev-rebuild: ## Rebuild and restart development services
	@echo "$(BLUE)Rebuilding development environment...$(NC)"
	@docker compose -f $(COMPOSE_DEV) down
	@docker compose -f $(COMPOSE_DEV) build --no-cache
	@docker compose -f $(COMPOSE_DEV) up -d
	@echo "$(GREEN)Development environment rebuilt and started$(NC)"

dev-logs: ## View development logs (all services)
	@docker compose -f $(COMPOSE_DEV) logs -f

dev-logs-backend: ## View backend logs only
	@docker compose -f $(COMPOSE_DEV) logs -f backend

frontend-dev: ## Start frontend development server (requires npm)
	@echo "$(BLUE)Starting frontend development server...$(NC)"
	@cd $(FRONTEND_DIR) && npm run dev

# =============================================================================
# Testing
# =============================================================================

test: test-unit test-integration ## Run all tests

test-unit: ## Run unit tests (backend + frontend)
	@echo "$(BLUE)Running unit tests...$(NC)"
	@$(MAKE) test-backend
	@$(MAKE) test-frontend
	@echo "$(GREEN)All unit tests passed!$(NC)"

test-backend: ## Run backend unit tests
	@echo "$(BLUE)Running backend tests...$(NC)"
	@cd $(BACKEND_DIR) && python -m pytest tests/ -v --ignore=tests/integration/

test-frontend: ## Run frontend unit tests
	@echo "$(BLUE)Running frontend tests...$(NC)"
	@cd $(FRONTEND_DIR) && npm test -- --run

test-integration: ## Run integration tests (requires Docker)
	@echo "$(BLUE)Running integration tests...$(NC)"
	@./scripts/run-integration-tests.sh

test-e2e: ## Run end-to-end tests (Playwright)
	@echo "$(BLUE)Running E2E tests...$(NC)"
	@cd $(FRONTEND_DIR) && npm run test:e2e

test-coverage: ## Run tests with coverage report
	@echo "$(BLUE)Running tests with coverage...$(NC)"
	@cd $(BACKEND_DIR) && python -m pytest tests/ --cov=app --cov-report=html --cov-report=term
	@echo "$(GREEN)Coverage report generated at backend/htmlcov/index.html$(NC)"

# =============================================================================
# Code Quality & Security
# =============================================================================

lint: ## Run linters (backend + frontend)
	@echo "$(BLUE)Running linters...$(NC)"
	@$(MAKE) lint-backend
	@$(MAKE) lint-frontend
	@echo "$(GREEN)Linting complete!$(NC)"

lint-backend: ## Lint backend code with ruff
	@echo "$(BLUE)Linting backend...$(NC)"
	@cd $(BACKEND_DIR) && python -m ruff check .

lint-frontend: ## Lint frontend code with ESLint
	@echo "$(BLUE)Linting frontend...$(NC)"
	@cd $(FRONTEND_DIR) && npm run lint

format: ## Format code (backend + frontend)
	@echo "$(BLUE)Formatting code...$(NC)"
	@cd $(BACKEND_DIR) && python -m ruff format .
	@cd $(FRONTEND_DIR) && npm run format 2>/dev/null || true
	@echo "$(GREEN)Formatting complete!$(NC)"

security-scan: ## Run security scans
	@echo "$(BLUE)Running security scans...$(NC)"
	@$(MAKE) security-backend
	@$(MAKE) security-frontend
	@echo "$(GREEN)Security scans complete!$(NC)"

security-backend: ## Scan backend for security issues
	@echo "$(BLUE)Scanning backend with Bandit...$(NC)"
	@cd $(BACKEND_DIR) && python -m bandit -r app/ -ll -ii || true
	@echo "$(BLUE)Checking dependencies with Safety...$(NC)"
	@cd $(BACKEND_DIR) && python -m safety check -r requirements.txt 2>/dev/null || true

security-frontend: ## Scan frontend for security issues
	@echo "$(BLUE)Scanning frontend dependencies...$(NC)"
	@cd $(FRONTEND_DIR) && npm audit --audit-level=high || true

# =============================================================================
# Build
# =============================================================================

build: build-backend build-frontend ## Build all Docker images

build-backend: ## Build backend Docker image
	@echo "$(BLUE)Building backend image...$(NC)"
	@docker build -t ncr-backend:latest $(BACKEND_DIR)
	@echo "$(GREEN)Backend image built$(NC)"

build-frontend: ## Build frontend Docker image
	@echo "$(BLUE)Building frontend image...$(NC)"
	@docker build -t ncr-frontend:latest $(FRONTEND_DIR)
	@echo "$(GREEN)Frontend image built$(NC)"

build-prod: ## Build production images
	@echo "$(BLUE)Building production images...$(NC)"
	@docker compose -f $(COMPOSE_PROD) build
	@echo "$(GREEN)Production images built$(NC)"

# =============================================================================
# Deployment
# =============================================================================

deploy-staging: ## Deploy to staging environment
	@echo "$(BLUE)Deploying to staging...$(NC)"
	@echo "$(YELLOW)Note: Configure staging settings in .env.staging$(NC)"
	@docker compose -f $(COMPOSE_PROD) --env-file .env.staging up -d
	@echo "$(GREEN)Deployed to staging$(NC)"

deploy-prod: ## Deploy to production (requires confirmation)
	@echo "$(RED)WARNING: You are about to deploy to PRODUCTION$(NC)"
	@read -p "Are you sure? [y/N] " confirm && [ "$$confirm" = "y" ]
	@echo "$(BLUE)Deploying to production...$(NC)"
	@docker compose -f $(COMPOSE_PROD) --env-file .env.prod up -d
	@echo "$(GREEN)Deployed to production$(NC)"

# =============================================================================
# Database Operations
# =============================================================================

db-shell: ## Open PostgreSQL shell
	@docker compose -f $(COMPOSE_DEV) exec postgres psql -U ncr_user -d ncr_db

db-migrate: ## Run database migrations
	@echo "$(BLUE)Running database migrations...$(NC)"
	@docker compose -f $(COMPOSE_DEV) exec backend alembic upgrade head
	@echo "$(GREEN)Migrations complete$(NC)"

db-reset: ## Reset database (WARNING: destroys all data)
	@echo "$(RED)WARNING: This will destroy all database data!$(NC)"
	@read -p "Are you sure? [y/N] " confirm && [ "$$confirm" = "y" ]
	@docker compose -f $(COMPOSE_DEV) down -v
	@docker compose -f $(COMPOSE_DEV) up -d postgres
	@sleep 5
	@docker compose -f $(COMPOSE_DEV) up -d
	@echo "$(GREEN)Database reset complete$(NC)"

# =============================================================================
# Redis Operations
# =============================================================================

redis-shell: ## Open Redis CLI
	@docker compose -f $(COMPOSE_DEV) exec redis redis-cli

redis-flush: ## Flush Redis cache
	@docker compose -f $(COMPOSE_DEV) exec redis redis-cli FLUSHALL
	@echo "$(GREEN)Redis cache flushed$(NC)"

# =============================================================================
# Backup & Restore
# =============================================================================

backup: ## Create backups of database and Redis
	@echo "$(BLUE)Creating backups...$(NC)"
	@./scripts/backup/backup-postgres.sh
	@./scripts/backup/backup-redis.sh
	@echo "$(GREEN)Backups created$(NC)"

restore: ## Restore from latest backup
	@echo "$(BLUE)Available backups:$(NC)"
	@ls -la backups/postgres/ 2>/dev/null || echo "No PostgreSQL backups found"
	@echo ""
	@read -p "Enter backup filename to restore: " backup_file && \
		./scripts/backup/restore-postgres.sh "backups/postgres/$$backup_file"

# =============================================================================
# Utilities
# =============================================================================

shell: ## Open shell in backend container
	@docker compose -f $(COMPOSE_DEV) exec backend /bin/bash

logs: ## View all logs
	@docker compose -f $(COMPOSE_DEV) logs -f

ps: ## Show running containers
	@docker compose -f $(COMPOSE_DEV) ps

health: ## Check health of all services
	@echo "$(BLUE)Checking service health...$(NC)"
	@echo ""
	@echo "Backend API:"
	@curl -sf http://localhost:8000/health && echo " $(GREEN)✓ Healthy$(NC)" || echo " $(RED)✗ Unhealthy$(NC)"
	@echo ""
	@echo "PostgreSQL:"
	@docker compose -f $(COMPOSE_DEV) exec -T postgres pg_isready -U ncr_user && echo "$(GREEN)✓ Healthy$(NC)" || echo "$(RED)✗ Unhealthy$(NC)"
	@echo ""
	@echo "Redis:"
	@docker compose -f $(COMPOSE_DEV) exec -T redis redis-cli ping && echo "$(GREEN)✓ Healthy$(NC)" || echo "$(RED)✗ Unhealthy$(NC)"

verify: ## Verify the installation (Phase 3 verification)
	@echo "$(BLUE)Running Phase 3 verification...$(NC)"
	@./scripts/verify-installation.sh

# =============================================================================
# Cleanup
# =============================================================================

clean: ## Stop services and remove containers
	@echo "$(BLUE)Cleaning up...$(NC)"
	@docker compose -f $(COMPOSE_DEV) down --remove-orphans
	@docker compose -f $(COMPOSE_TEST) down --remove-orphans 2>/dev/null || true
	@echo "$(GREEN)Cleanup complete$(NC)"

clean-all: ## Full cleanup including volumes and images
	@echo "$(RED)WARNING: This will remove all containers, volumes, and images!$(NC)"
	@read -p "Are you sure? [y/N] " confirm && [ "$$confirm" = "y" ]
	@docker compose -f $(COMPOSE_DEV) down -v --rmi local --remove-orphans
	@docker compose -f $(COMPOSE_TEST) down -v --remove-orphans 2>/dev/null || true
	@docker system prune -f
	@echo "$(GREEN)Full cleanup complete$(NC)"

# =============================================================================
# Dependency Management
# =============================================================================

update-deps: ## Update all dependencies
	@echo "$(BLUE)Updating dependencies...$(NC)"
	@cd $(BACKEND_DIR) && pip install --upgrade pip && pip install -r requirements.txt
	@cd $(FRONTEND_DIR) && npm update
	@echo "$(GREEN)Dependencies updated$(NC)"

check-deps: ## Check for outdated dependencies
	@echo "$(BLUE)Checking backend dependencies...$(NC)"
	@cd $(BACKEND_DIR) && pip list --outdated 2>/dev/null || true
	@echo ""
	@echo "$(BLUE)Checking frontend dependencies...$(NC)"
	@cd $(FRONTEND_DIR) && npm outdated 2>/dev/null || true
