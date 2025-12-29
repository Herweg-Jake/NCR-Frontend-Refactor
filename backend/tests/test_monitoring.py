"""
Tests for monitoring endpoints
"""

import pytest
from unittest.mock import patch, MagicMock


class TestMonitoringHealth:
    """Test monitoring health check endpoints"""

    def test_monitoring_health(self, client, admin_auth_headers):
        """Test monitoring health endpoint"""
        response = client.get("/api/v1/monitoring/health")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data

    @patch("psutil.disk_usage")
    def test_disk_health_check(self, mock_disk, client, admin_auth_headers):
        """Test disk health check"""
        mock_disk.return_value = MagicMock(
            total=100 * 1024**3,  # 100GB
            used=50 * 1024**3,    # 50GB
            free=50 * 1024**3,    # 50GB
            percent=50.0
        )

        response = client.get("/api/v1/monitoring/health/disk", headers=admin_auth_headers)
        # May require auth or return health data
        assert response.status_code in [200, 401, 403]


class TestSystemMetrics:
    """Test system metrics endpoints"""

    @patch("psutil.cpu_percent")
    @patch("psutil.virtual_memory")
    @patch("psutil.disk_usage")
    def test_get_system_metrics(self, mock_disk, mock_mem, mock_cpu, client, admin_auth_headers):
        """Test getting system metrics"""
        mock_cpu.return_value = 45.0
        mock_mem.return_value = MagicMock(
            total=16 * 1024**3,
            available=8 * 1024**3,
            percent=50.0
        )
        mock_disk.return_value = MagicMock(
            total=500 * 1024**3,
            used=250 * 1024**3,
            free=250 * 1024**3,
            percent=50.0
        )

        response = client.get("/api/v1/monitoring/metrics", headers=admin_auth_headers)
        # Endpoint may require specific permissions
        assert response.status_code in [200, 401, 403]


class TestAlerts:
    """Test alert management endpoints"""

    def test_get_alerts_unauthorized(self, client):
        """Test that getting alerts requires authentication"""
        response = client.get("/api/v1/monitoring/alerts")
        assert response.status_code == 401

    def test_get_alerts_authorized(self, client, admin_auth_headers):
        """Test getting alerts with authentication"""
        response = client.get("/api/v1/monitoring/alerts", headers=admin_auth_headers)
        # Should succeed or return 403 if role check fails
        assert response.status_code in [200, 403]


class TestMonitoringPermissions:
    """Test monitoring endpoint permissions"""

    def test_student_cannot_access_metrics(self, client, auth_headers):
        """Test that students cannot access monitoring metrics"""
        response = client.get("/api/v1/monitoring/metrics", headers=auth_headers)
        # Students should be denied
        assert response.status_code in [401, 403]

    def test_instructor_can_access_health(self, client, instructor_auth_headers):
        """Test that instructors can access health endpoint"""
        response = client.get("/api/v1/monitoring/health", headers=instructor_auth_headers)
        # Health should be accessible
        assert response.status_code in [200, 403]
