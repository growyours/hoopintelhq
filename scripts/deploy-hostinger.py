#!/usr/bin/env python3
"""Publish a reviewed Hoop Intel HQ commit from Agency to prepaid Hostinger."""
import argparse
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import urllib.error
import urllib.request
import uuid
import zipfile

DOMAIN = "hoopintelhq.com"
USERNAME = "u997726789"
API = "https://developers.hostinger.com/api/hosting/v1"
ROOT = Path(__file__).resolve().parent.parent


def request(url, method, data, headers, expected):
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=45) as response:
            if response.status not in expected:
                raise SystemExit(f"{method} failed with HTTP {response.status}")
            return response.read()
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{method} failed with HTTP {error.code}") from None


def package(commit):
    archive = subprocess.check_output(["git", "archive", commit], cwd=ROOT)
    output = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(archive)) as source, zipfile.ZipFile(
        output, "w", zipfile.ZIP_DEFLATED
    ) as destination:
        config = json.load(source.extractfile("vercel.json"))
        ignore = source.extractfile(".vercelignore").read().decode().splitlines()
        rules = [
            "DirectoryIndex index.html",
            "RewriteEngine On",
            r"RewriteCond %{HTTP_HOST} ^www\.hoopintelhq\.com$ [NC]",
            "RewriteRule ^ https://hoopintelhq.com%{REQUEST_URI} [R=308,L,NE]",
            r"RewriteCond %{THE_REQUEST} \s/+index(?:\.html)?[?\s] [NC]",
            "RewriteRule ^index(?:\\.html)?$ / [R=308,L]",
        ]
        rules.extend(
            f'Header always set {header["key"]} "{header["value"]}"'
            for header in config["headers"][0]["headers"]
        )
        rules.extend([
            '<FilesMatch "\\.(css|js|jpg|webp)$">',
            'Header set Cache-Control "public, max-age=86400, stale-while-revalidate=604800"',
            "</FilesMatch>",
        ])
        destination.writestr(".htaccess", "\n".join(rules) + "\n")
        for member in source.getmembers():
            name = member.name
            if not member.isfile() or name.startswith(".") or name == "vercel.json":
                continue
            if any(name == rule or (rule.endswith("/") and name.startswith(rule)) for rule in ignore):
                continue
            content = source.extractfile(member).read()
            if name == "index.html":
                content = content.replace(b'<script src="/assets/va.js"></script>\n', b'')
                content = content.replace(b'<script defer src="/_vercel/insights/script.js"></script>\n', b'')
                if b"/_vercel/" in content:
                    raise SystemExit("Unexpected Vercel dependency in index.html")
            destination.writestr(name, content)
        destination.writestr("build-stamp.txt", commit + "\n")
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("commit", help="Reviewed Git commit or ref")
    parser.add_argument("--package-only", type=Path)
    args = parser.parse_args()
    commit = subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", f"{args.commit}^{{commit}}"],
        cwd=ROOT, text=True
    ).strip()
    archive = package(commit)
    if args.package_only:
        args.package_only.write_bytes(archive)
        return
    headers = {
        "Authorization": "Bearer " + os.environ["HOSTINGER_API_TOKEN"],
        "Content-Type": "application/json",
        "User-Agent": "curl/8.7.1",
    }
    scope = json.dumps({"username": USERNAME, "domain": DOMAIN}).encode()
    upload = json.loads(request(API + "/files/upload-urls", "POST", scope, headers, {200, 201}))
    name = f"hoopintel-{commit[:12]}-{uuid.uuid4().hex[:8]}.zip"
    url = f'{upload["url"].rstrip("/")}/{name}?override=true'
    auth = {"X-Auth": upload["auth_key"], "X-Auth-Rest": upload["rest_auth_key"],
            "Tus-Resumable": "1.0.0", "Upload-Offset": "0", "User-Agent": "curl/8.7.1"}
    request(url, "POST", b"", {**auth, "Upload-Length": str(len(archive))}, {200, 201, 204})
    request(url, "PATCH", archive, {**auth, "Content-Type": "application/offset+octet-stream"}, {204})
    deploy = f"{API}/accounts/{USERNAME}/websites/{DOMAIN}/deploy"
    request(deploy, "POST", json.dumps({"archive_path": name}).encode(), headers, {200, 201, 202, 204})
    print(f"Hostinger accepted {commit} ({len(archive)} bytes). Verify /build-stamp.txt and public routes.")


if __name__ == "__main__":
    main()
