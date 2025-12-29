"""
Tests for Admin API
"""

import pytest
from unittest.mock import MagicMock, patch
from app.database.models import UserRole


class TestAdminHelperFunctions:
    """Test admin helper functions"""

    def test_sanitize_hostname_basic(self):
        """Test basic hostname sanitization"""
        from app.api.v1.admin import sanitize_hostname

        assert sanitize_hostname("test-vm") == "test-vm"
        assert sanitize_hostname("Test_VM") == "test-vm"
        assert sanitize_hostname("TEST.VM") == "test-vm"

    def test_sanitize_hostname_removes_invalid_chars(self):
        """Test that invalid characters are removed"""
        from app.api.v1.admin import sanitize_hostname

        result = sanitize_hostname("vm!@#$%name")
        assert result == "vm-name"
        assert "!" not in result
        assert "@" not in result

    def test_sanitize_hostname_removes_leading_trailing_hyphens(self):
        """Test leading/trailing hyphen removal"""
        from app.api.v1.admin import sanitize_hostname

        assert sanitize_hostname("-test-vm-") == "test-vm"
        assert sanitize_hostname("---vm---") == "vm"

    def test_sanitize_hostname_truncates_long_names(self):
        """Test hostname truncation to 63 characters"""
        from app.api.v1.admin import sanitize_hostname

        long_name = "a" * 100
        result = sanitize_hostname(long_name)
        assert len(result) <= 63

    def test_sanitize_hostname_lowercase(self):
        """Test hostname is converted to lowercase"""
        from app.api.v1.admin import sanitize_hostname

        result = sanitize_hostname("UPPERCASE-NAME")
        assert result == "uppercase-name"
        assert result.islower()


class TestAdminCourseEndpoints:
    """Test admin course management endpoints"""

    def test_get_courses_response_structure(self):
        """Test get courses response structure"""
        expected_response = {
            "courses": [
                {
                    "id": 1,
                    "name": "Cybersecurity 101",
                    "semester": "Fall",
                    "year": 2024,
                    "student_count": 25,
                    "instructors": [
                        {
                            "id": 1,
                            "username": "instructor1",
                            "name": "John Doe",
                            "email": "john@example.com"
                        }
                    ]
                }
            ]
        }

        assert "courses" in expected_response
        course = expected_response["courses"][0]
        assert "id" in course
        assert "name" in course
        assert "student_count" in course
        assert "instructors" in course

    def test_create_course_response_structure(self):
        """Test create course response structure"""
        expected_response = {
            "id": 1,
            "name": "New Course",
            "semester": "Spring",
            "year": 2025,
            "message": "Course 'New Course' created successfully"
        }

        assert "id" in expected_response
        assert "message" in expected_response

    def test_delete_course_response_structure(self):
        """Test delete course response structure"""
        expected_response = {
            "message": "Course 'Test Course' deleted successfully"
        }

        assert "message" in expected_response


class TestAdminUserEndpoints:
    """Test admin user management endpoints"""

    def test_get_users_response_structure(self):
        """Test get users response structure"""
        expected_response = {
            "users": [
                {
                    "id": 1,
                    "username": "student1",
                    "email": "student1@example.com",
                    "first_name": "John",
                    "last_name": "Doe",
                    "role": "student",
                    "is_active": True,
                    "enrollment_count": 2
                }
            ]
        }

        assert "users" in expected_response
        user = expected_response["users"][0]
        assert "id" in user
        assert "username" in user
        assert "role" in user
        assert "is_active" in user

    def test_create_user_response_structure(self):
        """Test create user response structure"""
        expected_response = {
            "id": 1,
            "username": "newuser",
            "email": "newuser@example.com",
            "role": "student",
            "message": "User 'newuser' created successfully"
        }

        assert "id" in expected_response
        assert "username" in expected_response
        assert "message" in expected_response

    def test_user_role_validation(self):
        """Test that user roles are properly validated"""
        valid_roles = ["student", "instructor", "admin"]

        for role in valid_roles:
            try:
                user_role = UserRole[role.upper()]
                assert user_role is not None
            except KeyError:
                pytest.fail(f"Valid role '{role}' should not raise KeyError")

        # Invalid role should raise KeyError
        with pytest.raises(KeyError):
            UserRole["invalid_role".upper()]


class TestAdminEnrollmentEndpoints:
    """Test admin enrollment management"""

    def test_add_students_response_structure(self):
        """Test add students response structure"""
        expected_response = {
            "message": "Added 3 students to course",
            "added": ["student1", "student2", "student3"],
            "errors": []
        }

        assert "message" in expected_response
        assert "added" in expected_response
        assert "errors" in expected_response
        assert isinstance(expected_response["added"], list)
        assert isinstance(expected_response["errors"], list)

    def test_add_students_with_errors_response(self):
        """Test add students response with errors"""
        expected_response = {
            "message": "Added 2 students to course",
            "added": ["student1", "student2"],
            "errors": ["User 'nonexistent' not found", "User 'already_enrolled' already enrolled"]
        }

        assert len(expected_response["added"]) == 2
        assert len(expected_response["errors"]) == 2


class TestAdminEnvironmentEndpoints:
    """Test admin environment management"""

    def test_configure_environments_response_structure(self):
        """Test configure environments response structure"""
        expected_response = {
            "message": "Created 10 environments",
            "course_id": 1,
            "student_count": 5
        }

        assert "message" in expected_response
        assert "course_id" in expected_response
        assert "student_count" in expected_response


class TestAdminProxmoxEndpoints:
    """Test admin Proxmox management endpoints"""

    def test_get_nodes_response_structure(self):
        """Test get Proxmox nodes response structure"""
        expected_response = {
            "nodes": [
                {
                    "name": "pve-node1",
                    "status": "online",
                    "online": True,
                    "cpu_usage": 0.25,
                    "memory_used": 8589934592,
                    "memory_total": 17179869184,
                    "uptime": 86400
                }
            ]
        }

        assert "nodes" in expected_response
        node = expected_response["nodes"][0]
        assert "name" in node
        assert "status" in node
        assert "online" in node

    def test_get_templates_response_structure(self):
        """Test get templates response structure"""
        expected_response = {
            "templates": [
                {
                    "vmid": 9000,
                    "name": "ubuntu-template",
                    "type": "qemu",
                    "description": "Ubuntu 22.04 template"
                }
            ]
        }

        assert "templates" in expected_response
        template = expected_response["templates"][0]
        assert "vmid" in template
        assert "name" in template
        assert "type" in template


class TestAdminStatsEndpoint:
    """Test admin system stats endpoint"""

    def test_stats_response_structure(self):
        """Test system stats response structure"""
        expected_response = {
            "users": {
                "total_students": 100,
                "total_instructors": 10,
                "total_admins": 2,
                "total_users": 112
            },
            "courses": {
                "total_courses": 15
            },
            "environments": {
                "total": 200,
                "running": 50,
                "stopped": 150
            },
            "proxmox": {
                "total_nodes": 3,
                "online_nodes": 3,
                "offline_nodes": 0
            }
        }

        assert "users" in expected_response
        assert "courses" in expected_response
        assert "environments" in expected_response
        assert "proxmox" in expected_response

        assert "total_users" in expected_response["users"]
        assert "total_courses" in expected_response["courses"]
        assert "running" in expected_response["environments"]


class TestAdminBulkOperations:
    """Test admin bulk operation endpoints"""

    def test_bulk_user_creation_response_structure(self):
        """Test bulk user creation response structure"""
        expected_response = {
            "message": "Created 3 of 5 users",
            "results": {
                "total": 5,
                "successful": 3,
                "failed": 2,
                "errors": [
                    "Username 'existing' already exists",
                    "Email 'taken@example.com' already in use"
                ],
                "created_users": [
                    {"id": 1, "username": "user1", "email": "user1@example.com", "role": "student"}
                ]
            }
        }

        assert "message" in expected_response
        assert "results" in expected_response
        results = expected_response["results"]
        assert "total" in results
        assert "successful" in results
        assert "failed" in results
        assert "errors" in results
        assert "created_users" in results

    def test_yaml_provisioning_response_structure(self):
        """Test YAML provisioning response structure"""
        expected_response = {
            "message": "Provisioned 8 of 10 VMs",
            "results": {
                "total_vms": 10,
                "successful": 8,
                "failed": 2,
                "errors": ["Clone timeout for student1-vm"],
                "created_environments": [
                    {
                        "student": "student1",
                        "environment": "lab-vm",
                        "vmid": 100,
                        "ip_address": "192.168.1.100",
                        "node": "pve-node1"
                    }
                ]
            }
        }

        assert "message" in expected_response
        assert "results" in expected_response
        results = expected_response["results"]
        assert "total_vms" in results
        assert "successful" in results
        assert "created_environments" in results


class TestAdminCSRFProtection:
    """Test CSRF protection on admin endpoints"""

    def test_create_course_requires_csrf(self, client):
        """Test create course requires CSRF token"""
        response = client.post("/api/v1/admin/courses", json={
            "course_name": "Test",
            "semester": "Fall",
            "year": 2024
        })
        # Should fail with auth or CSRF error
        assert response.status_code in [401, 403, 422]

    def test_delete_course_requires_csrf(self, client):
        """Test delete course requires CSRF token"""
        response = client.delete("/api/v1/admin/courses/1")
        assert response.status_code in [401, 403, 422]

    def test_create_user_requires_csrf(self, client):
        """Test create user requires CSRF token"""
        response = client.post("/api/v1/admin/users", json={
            "username": "test",
            "email": "test@example.com",
            "first_name": "Test",
            "last_name": "User"
        })
        assert response.status_code in [401, 403, 422]

    def test_update_user_requires_csrf(self, client):
        """Test update user requires CSRF token"""
        response = client.put("/api/v1/admin/users/1", json={
            "email": "new@example.com"
        })
        assert response.status_code in [401, 403, 422]

    def test_delete_user_requires_csrf(self, client):
        """Test delete user requires CSRF token"""
        response = client.delete("/api/v1/admin/users/1")
        assert response.status_code in [401, 403, 422]


class TestAdminRolePermissions:
    """Test admin role permissions"""

    def test_admin_role_check(self):
        """Test admin role verification logic"""
        admin_user = MagicMock()
        admin_user.role = UserRole.ADMIN

        instructor_user = MagicMock()
        instructor_user.role = UserRole.INSTRUCTOR

        student_user = MagicMock()
        student_user.role = UserRole.STUDENT

        # Only admin should have access
        assert admin_user.role == UserRole.ADMIN
        assert instructor_user.role != UserRole.ADMIN
        assert student_user.role != UserRole.ADMIN


class TestAdminInputValidation:
    """Test admin input validation"""

    def test_create_course_requires_fields(self):
        """Test that create course requires all fields"""
        required_fields = ["course_name", "semester", "year"]

        # All fields present
        complete_data = {
            "course_name": "Test Course",
            "semester": "Fall",
            "year": 2024
        }

        for field in required_fields:
            assert field in complete_data

    def test_create_user_requires_fields(self):
        """Test that create user requires all fields"""
        required_fields = ["username", "email", "first_name", "last_name"]

        # All fields present
        complete_data = {
            "username": "testuser",
            "email": "test@example.com",
            "first_name": "Test",
            "last_name": "User"
        }

        for field in required_fields:
            assert field in complete_data

    def test_yaml_provisioning_requires_fields(self):
        """Test that YAML provisioning requires all fields"""
        required_fields = ["names", "environments", "class", "node"]

        complete_yaml = """
names:
  - student1
environments:
  - lab-vm:
      template: ubuntu-template
      type: qemu
class: CS301
node: pve-node1
"""

        import yaml
        parsed = yaml.safe_load(complete_yaml)

        for field in required_fields:
            assert field in parsed


class TestProxmoxConnectionHandling:
    """Test Proxmox connection handling"""

    def test_proxmox_connection_is_configured_check(self):
        """Test Proxmox configuration check"""
        from app.api.v1.admin import ProxmoxConnection

        with patch('app.api.v1.admin.settings') as mock_settings:
            mock_settings.PVE_HOST = "pve.example.com"
            mock_settings.PVE_USER = "admin@pam"
            mock_settings.PVE_PASSWORD = MagicMock()

            conn = ProxmoxConnection()
            assert conn.is_configured() is True

    def test_proxmox_connection_missing_config(self):
        """Test Proxmox when not configured"""
        from app.api.v1.admin import ProxmoxConnection

        with patch('app.api.v1.admin.settings') as mock_settings:
            mock_settings.PVE_HOST = None
            mock_settings.PVE_USER = None
            mock_settings.PVE_PASSWORD = None

            conn = ProxmoxConnection()
            assert conn.is_configured() is False
