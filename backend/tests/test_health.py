"""
Tests for health check endpoints
"""

import pytest


class TestHealthEndpoints:
    """Test health check endpoints"""

    def test_health_endpoint(self, client):
        """Test /health returns ok status"""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert "environment" in data

    def test_root_endpoint(self, client):
        """Test / returns API info"""
        response = client.get("/")
        assert response.status_code == 200
        data = response.json()
        assert data["message"] == "Nevada Cyber Range API"
        assert data["version"] == "2.0.0"
        assert "endpoints" in data
        assert "environment" in data

    def test_root_has_expected_endpoints(self, client):
        """Test root endpoint lists all expected endpoints"""
        response = client.get("/")
        data = response.json()
        expected_endpoints = ["health", "docs", "auth", "vms", "assignments", "monitoring", "websocket"]
        for endpoint in expected_endpoints:
            assert endpoint in data["endpoints"]
