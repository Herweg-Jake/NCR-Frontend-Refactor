#!/usr/bin/env python3
"""
Generate OpenAPI specification file from FastAPI app.

Usage:
    python scripts/generate_openapi.py

Outputs:
    - docs/openapi.json
    - docs/openapi.yaml
"""

import json
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))


def generate_openapi_spec():
    """Generate OpenAPI specification from FastAPI app."""
    try:
        import yaml
    except ImportError:
        print("Installing PyYAML for YAML output...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "pyyaml", "-q"])
        import yaml

    # Import the FastAPI app
    from app_main import app

    # Get OpenAPI schema
    openapi_schema = app.openapi()

    # Create docs directory
    docs_dir = Path(__file__).parent.parent.parent / "docs" / "api"
    docs_dir.mkdir(parents=True, exist_ok=True)

    # Write JSON format
    json_path = docs_dir / "openapi.json"
    with open(json_path, "w") as f:
        json.dump(openapi_schema, f, indent=2)
    print(f"Generated: {json_path}")

    # Write YAML format
    yaml_path = docs_dir / "openapi.yaml"
    with open(yaml_path, "w") as f:
        yaml.dump(openapi_schema, f, default_flow_style=False, sort_keys=False, allow_unicode=True)
    print(f"Generated: {yaml_path}")

    # Print summary
    print(f"\nOpenAPI Specification v{openapi_schema.get('openapi', 'unknown')}")
    print(f"API Version: {openapi_schema.get('info', {}).get('version', 'unknown')}")
    print(f"Title: {openapi_schema.get('info', {}).get('title', 'unknown')}")

    paths = openapi_schema.get('paths', {})
    print(f"Endpoints: {len(paths)}")

    # Count by method
    method_counts = {}
    for path, methods in paths.items():
        for method in methods:
            if method.upper() in ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']:
                method_counts[method.upper()] = method_counts.get(method.upper(), 0) + 1

    print("Methods:", ", ".join(f"{m}: {c}" for m, c in sorted(method_counts.items())))


if __name__ == "__main__":
    generate_openapi_spec()
