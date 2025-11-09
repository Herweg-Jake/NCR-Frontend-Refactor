## API Documentation

### Proxy
| Method | Endpoint         | Description        |
| ------ | ---------------- | ------------------ |
| GET    | `/proxy/health`  | Check proxy health |
| POST   | `/proxy/restart` | Restart the proxy  |

### Route Management
| Method | Endpoint                 | Description                                |
|--------|--------------------------|--------------------------------------------|
| GET    | `/routes`                | Retrieve all routes                        |
| POST   | `/routes`                | Add a new route                            |
| POST   | `/routes/reload`         | Reload all routes                          |
| GET    | `/routes/{container_id}` | Retrieve route information for a container |
| PUT    | `/routes/{container_id}` | Update route information for a container   |
| DELETE | `/routes/{container_id}` | Delete route information for a container   |

### Service Management
| Method | Endpoint                          | Description                           |
|--------|-----------------------------------|---------------------------------------|
| GET    | `/routes/{container_id}/services` | List services in a specific container |
| POST   | `/routes/{container_id}/services` | Add a service to a container          |
| PUT    | `/routes/{container_id}/services` | Update a service for a container      |
| DELETE | `/routes/{container_id}/services` | Remove a service from a container     |
