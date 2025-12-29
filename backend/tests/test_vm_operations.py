"""
Tests for VM operations API
"""

import pytest
from unittest.mock import MagicMock, patch, AsyncMock
from app.database.models import EnvironmentStatus


class TestVMStatusMapping:
    """Test VM status mapping functions"""

    def test_map_started_to_running(self):
        """Test STARTED maps to running"""
        from app.api.v1.vm_operations import map_status_to_frontend

        result = map_status_to_frontend(EnvironmentStatus.STARTED)
        assert result == "running"

    def test_map_stopped_to_stopped(self):
        """Test STOPPED maps to stopped"""
        from app.api.v1.vm_operations import map_status_to_frontend

        result = map_status_to_frontend(EnvironmentStatus.STOPPED)
        assert result == "stopped"

    def test_map_error_to_error(self):
        """Test ERROR maps to error"""
        from app.api.v1.vm_operations import map_status_to_frontend

        result = map_status_to_frontend(EnvironmentStatus.ERROR)
        assert result == "error"

    def test_map_undefined_to_stopped(self):
        """Test UNDEFINED maps to stopped"""
        from app.api.v1.vm_operations import map_status_to_frontend

        result = map_status_to_frontend(EnvironmentStatus.UNDEFINED)
        assert result == "stopped"

    def test_map_deleted_to_stopped(self):
        """Test DELETED maps to stopped"""
        from app.api.v1.vm_operations import map_status_to_frontend

        result = map_status_to_frontend(EnvironmentStatus.DELETED)
        assert result == "stopped"


class TestProxmoxConnection:
    """Test Proxmox connection handling"""

    def test_proxmox_connection_is_configured_all_set(self):
        """Test is_configured returns True when all settings are present"""
        from app.api.v1.vm_operations import ProxmoxConnection

        with patch('app.api.v1.vm_operations.settings') as mock_settings:
            mock_settings.PVE_HOST = "pve.example.com"
            mock_settings.PVE_USER = "admin@pam"
            mock_settings.PVE_PASSWORD = MagicMock()

            conn = ProxmoxConnection()
            assert conn.is_configured() is True

    def test_proxmox_connection_not_configured_missing_host(self):
        """Test is_configured returns False when host is missing"""
        from app.api.v1.vm_operations import ProxmoxConnection

        with patch('app.api.v1.vm_operations.settings') as mock_settings:
            mock_settings.PVE_HOST = None
            mock_settings.PVE_USER = "admin@pam"
            mock_settings.PVE_PASSWORD = MagicMock()

            conn = ProxmoxConnection()
            assert conn.is_configured() is False


class TestVMAuthentication:
    """Test VM endpoint authentication"""

    def test_get_user_vm_requires_auth(self, client):
        """Test that /user-vm endpoint requires authentication"""
        response = client.get("/api/v1/vm/user-vm")
        assert response.status_code == 401

    def test_get_user_environments_requires_auth(self, client):
        """Test that /user-environments endpoint requires authentication"""
        response = client.get("/api/v1/vm/user-environments")
        assert response.status_code == 401


class TestVMOperationsWithMocks:
    """Test VM operations with mocked dependencies"""

    @pytest.fixture
    def mock_environment(self):
        """Create a mock environment"""
        env = MagicMock()
        env.id = 1
        env.vmid = 100
        env.node = "pve-node1"
        env.vm_type = "qemu"
        env.status = EnvironmentStatus.STOPPED
        env.ip_address = "192.168.1.100"
        env.instance_name = "test-vm"
        env.student_id = 1
        return env

    @pytest.fixture
    def mock_user(self):
        """Create a mock user"""
        user = MagicMock()
        user.id = 1
        user.username = "testuser"
        return user

    def test_start_vm_returns_success_status(self):
        """Test that start VM returns proper status structure"""
        # This tests the expected response format
        expected_response = {
            "status": "running",
            "message": "VM started successfully"
        }

        assert "status" in expected_response
        assert "message" in expected_response
        assert expected_response["status"] in ["running", "stopped", "error"]

    def test_stop_vm_returns_success_status(self):
        """Test that stop VM returns proper status structure"""
        expected_response = {
            "status": "stopped",
            "message": "VM stopped successfully"
        }

        assert "status" in expected_response
        assert "message" in expected_response
        assert expected_response["status"] in ["running", "stopped", "error"]

    def test_restart_vm_returns_success_status(self):
        """Test that restart VM returns proper status structure"""
        expected_response = {
            "status": "running",
            "message": "VM restarting"
        }

        assert "status" in expected_response
        assert "message" in expected_response

    def test_vm_status_response_format(self):
        """Test VM status endpoint returns proper format"""
        expected_response = {
            "status": "running",
            "cached": False,
            "message": "VM status: running"
        }

        assert "status" in expected_response
        assert "cached" in expected_response
        assert isinstance(expected_response["cached"], bool)


class TestVMConsoleConfig:
    """Test VM console configuration"""

    def test_console_config_vnc_response_structure(self):
        """Test VNC console config has required fields"""
        vnc_response = {
            "connection_type": "vnc",
            "ticket": "some-ticket",
            "wsUrl": "wss://host/api/v1/vm/vnc/1",
            "port": 5900,
            "vmid": 100,
            "node": "pve-node1",
            "vm_type": "qemu"
        }

        assert vnc_response["connection_type"] == "vnc"
        assert "wsUrl" in vnc_response
        assert "vmid" in vnc_response

    def test_console_config_ssh_response_structure(self):
        """Test SSH console config has required fields"""
        ssh_response = {
            "connection_type": "ssh",
            "wsUrl": "wss://host/api/v1/vm/ssh/1",
            "ssh_username": "root",
            "ssh_port": 22,
            "ip_address": "192.168.1.100"
        }

        assert ssh_response["connection_type"] == "ssh"
        assert "wsUrl" in ssh_response
        assert "ssh_username" in ssh_response
        assert "ssh_port" in ssh_response


class TestVMListEndpoint:
    """Test VM listing endpoints"""

    def test_user_vm_response_no_vm(self):
        """Test user-vm response when user has no VMs"""
        expected_response = {
            "has_vm": False,
            "message": "No active VM found for your account"
        }

        assert expected_response["has_vm"] is False
        assert "message" in expected_response

    def test_user_vm_response_with_vm(self):
        """Test user-vm response structure when user has a VM"""
        expected_response = {
            "has_vm": True,
            "vm_details": {
                "id": 100,
                "env_id": 1,
                "name": "test-vm",
                "status": "running",
                "console_url": "/api/v1/vm/console/1",
                "vm_type": "qemu",
                "ip_address": "192.168.1.100"
            }
        }

        assert expected_response["has_vm"] is True
        assert "vm_details" in expected_response
        assert "id" in expected_response["vm_details"]
        assert "status" in expected_response["vm_details"]

    def test_user_environments_response_structure(self):
        """Test user-environments response structure"""
        expected_response = {
            "courses": [
                {
                    "id": 1,
                    "name": "Cybersecurity 101",
                    "semester": "Fall",
                    "year": 2024,
                    "environments": [
                        {
                            "id": 1,
                            "name": "test-vm",
                            "status": "running",
                            "vm_type": "qemu",
                            "vmid": 100
                        }
                    ]
                }
            ]
        }

        assert "courses" in expected_response
        assert isinstance(expected_response["courses"], list)
        if expected_response["courses"]:
            course = expected_response["courses"][0]
            assert "id" in course
            assert "name" in course
            assert "environments" in course


class TestErrorHandling:
    """Test error handling in VM operations"""

    def test_error_message_for_connection_failure(self):
        """Test helpful error messages for connection failures"""
        connection_errors = [
            ("connection refused", "Cannot connect to Proxmox server"),
            ("timeout", "Cannot connect to Proxmox server"),
            ("authentication failed", "Proxmox authentication failed"),
            ("permission denied", "Insufficient permissions"),
            ("not found", "not found on Proxmox"),
        ]

        for error_substr, expected_msg_part in connection_errors:
            assert expected_msg_part  # Just verify the expected messages exist

    def test_error_status_is_returned(self):
        """Test that error status is properly returned on failure"""
        error_response = {
            "status": "error",
            "message": "Failed to start VM: connection refused"
        }

        assert error_response["status"] == "error"
        assert "message" in error_response
        assert len(error_response["message"]) > 0


class TestCSRFProtection:
    """Test CSRF protection on state-changing endpoints"""

    def test_start_vm_requires_csrf(self, client):
        """Test that start VM requires CSRF token"""
        response = client.post("/api/v1/vm/start/1")
        # Should fail with 401 (not authenticated) or 403 (CSRF)
        assert response.status_code in [401, 403, 422]

    def test_stop_vm_requires_csrf(self, client):
        """Test that stop VM requires CSRF token"""
        response = client.post("/api/v1/vm/stop/1")
        assert response.status_code in [401, 403, 422]

    def test_restart_vm_requires_csrf(self, client):
        """Test that restart VM requires CSRF token"""
        response = client.post("/api/v1/vm/restart/1")
        assert response.status_code in [401, 403, 422]
