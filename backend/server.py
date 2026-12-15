import base64
import binascii
import datetime as dt
import hashlib
import hmac
import io
import json
import logging
import mimetypes
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import time
import uuid
import warnings
import zipfile
from contextlib import closing
from email import policy as email_policy
from email.parser import BytesParser
from html import unescape
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, unquote_to_bytes, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from xml.etree import ElementTree
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import xlsxwriter
from cryptography.fernet import Fernet, InvalidToken
from pptx import Presentation

WEB_ROOT = Path(__file__).resolve().parent.parent / "frontend"
AI_INSTRUCTIONS_PATH = WEB_ROOT.parent / "AI.md"
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", "/data/fieldnotes.sqlite3"))
NOTES_ROOT = Path(os.environ.get("NOTES_PATH", "/notes")).resolve()
DOCUMENTS_ROOT = Path(os.environ.get("DOCUMENTS_PATH", "/documents")).resolve()
COLLABORA_URL = os.environ.get("COLLABORA_URL", "").strip().rstrip("/")
WOPI_BASE_URL = os.environ.get("WOPI_BASE_URL", "").strip().rstrip("/")
WOPI_SECRET = os.environ.get("WOPI_SECRET", "")
APP_VERSION = os.environ.get("APP_VERSION", "1.0.0").strip() or "1.0.0"
LEGACY_DEFAULT_CLASS_ID = "ict-networking"
VAPID_PRIVATE_KEY_PATH = Path(
    os.environ.get("VAPID_PRIVATE_KEY_PATH", str(DATABASE_PATH.parent / "vapid_private.pem"))
)
VAPID_SUBJECT = os.environ.get("VAPID_SUBJECT", "mailto:fieldnotes@example.com")
WOPI_SECRET_KEY_PATH = Path(
    os.environ.get(
        "WOPI_SECRET_KEY_PATH",
        str(DATABASE_PATH.parent / ".wopi-secret.key"),
    )
)
SERVER_STARTED_AT = time.monotonic()
MAX_REQUEST_SIZE = 5 * 1024 * 1024
MAX_NOTE_REQUEST_SIZE = 2 * 1024 * 1024
MAX_NOTE_IMAGE_SIZE = 20 * 1024 * 1024
MAX_DOCUMENT_UPLOAD_SIZE = 100 * 1024 * 1024
MAX_PINNED_NOTES = 20
MAX_PINNED_NOTE_FOLDERS = 20
MAX_WOPI_FILE_SIZE = 100 * 1024 * 1024
MAX_WOPI_TOKEN_AGE = 10 * 60 * 60
MAX_WOPI_LOCK_AGE = 30 * 60
MAX_COLLABORA_DISCOVERY_SIZE = 2 * 1024 * 1024
MAX_COLLABORA_CAPABILITIES_SIZE = 128 * 1024
MAX_QUIZ_PACKAGE_SIZE = 25 * 1024 * 1024
MAX_DOCX_CONVERSION_SIZE = 25 * 1024 * 1024
MAX_IMAGE_PDF_REQUEST_SIZE = 105 * 1024 * 1024
MAX_IMAGE_PDF_TOTAL_SIZE = 100 * 1024 * 1024
MAX_IMAGE_PDF_FILE_SIZE = 20 * 1024 * 1024
MAX_IMAGE_PDF_FILES = 20
MAX_IMAGE_PDF_IMAGE_PIXELS = 40_000_000
MAX_IMAGE_PDF_TOTAL_PIXELS = 120_000_000
MAX_CONVERTED_PDF_SIZE = 100 * 1024 * 1024
MAX_DOCX_UNCOMPRESSED_SIZE = 100 * 1024 * 1024
DOCX_CONVERSION_TIMEOUT = 90
MAX_SEARCH_QUERY_LENGTH = 200
MAX_CALENDAR_REQUEST_SIZE = 32 * 1024
NOTE_IMAGE_DIRECTORY = ".fieldnotes-images"
QUIZ_IMAGE_DIRECTORY = "images"
NOTE_IMAGE_TYPES = {
    "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/gif": (".gif", b"GIF8"),
    "image/webp": (".webp", b"RIFF"),
    "image/bmp": (".bmp", b"BM"),
}
NOTE_IMAGE_EXTENSIONS = {
    extension: content_type
    for content_type, (extension, _) in NOTE_IMAGE_TYPES.items()
}
NOTE_IMAGE_NAME = re.compile(r"^[a-f0-9]{32}\.(?:png|jpg|jpeg|gif|webp|bmp)$")
QUIZ_ASSET_PATH = (DATABASE_PATH.parent / "quizzes").resolve()
CLASS_COLORS = ("#85e0c1", "#a7c8ff", "#f1c987", "#ff9a94", "#c0a2f5", "#9ed5db")
EVENT_TYPES = {"lecture", "lab", "exam", "other"}
REMINDER_TYPES = {"day_before", "due_date", "overdue_daily"}
THEME_IDS = {
    "network", "ocean", "forest", "violet", "amber", "arctic", "cobalt", "crimson",
    "cyberpunk", "ember", "lavender", "monochrome", "rose", "solarized", "terminal",
}
DASHBOARD_WIDGET_IDS = {
    "featuredQuiz",
    "overviewStats",
    "weeklySchedule",
    "upcomingAssignments",
    "classes",
    "pinnedNotes",
    "quickActions",
}
DEFAULT_DASHBOARD_LAYOUT = {
    "order": [
        "featuredQuiz",
        "overviewStats",
        "weeklySchedule",
        "upcomingAssignments",
        "classes",
        "pinnedNotes",
        "quickActions",
    ],
    "hidden": [],
    "wide": ["weeklySchedule"],
}
DISCORD_EVENTS = {
    "due_reminder",
    "assignment_created",
    "assignment_updated",
    "assignment_completed",
}
PUSH_ENDPOINT_HOSTS = {
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
}
DISCORD_WEBHOOK_PATH = re.compile(r"^/api/webhooks/\d+/[A-Za-z0-9._-]+$")
WOPI_ROUTE = re.compile(r"^/wopi/files/([A-Za-z0-9_-]+)(/contents)?$")
COLLABORA_DOCUMENT_EXTENSIONS = {
    ".doc", ".docm", ".docx", ".dot", ".dotm", ".dotx", ".odt", ".ott",
    ".rtf", ".xls", ".xlsm", ".xlsx", ".xlt", ".xltm", ".xltx", ".ods",
    ".ots", ".csv", ".ppt", ".pptm", ".pptx", ".pot", ".potm", ".potx",
    ".odp", ".otp",
}
COLLABORA_ACTION_CACHE = {}
WOPI_LOCKS = {}
WOPI_LOCK_GUARD = threading.Lock()
VAPID_PUBLIC_KEY = ""


def notes_path(relative_path, allow_root=False):
    if not isinstance(relative_path, str) or "\\" in relative_path or "\0" in relative_path:
        raise ValueError("Invalid notes path.")
    if not relative_path and allow_root:
        return NOTES_ROOT
    parts = relative_path.split("/")
    if not relative_path or any(part in ("", ".", "..") for part in parts):
        raise ValueError("Invalid notes path.")
    if NOTE_IMAGE_DIRECTORY in parts:
        raise ValueError("Invalid notes path.")
    target = NOTES_ROOT.joinpath(*parts)
    if not target.resolve().is_relative_to(NOTES_ROOT):
        raise ValueError("Invalid notes path.")
    current = NOTES_ROOT
    for part in parts:
        current = current / part
        if current.is_symlink():
            raise ValueError("Symbolic links are not supported in the notes folder.")
    return target


def documents_path(relative_path, allow_root=False):
    if not isinstance(relative_path, str) or "\\" in relative_path or "\0" in relative_path:
        raise ValueError("Invalid document path.")
    if not relative_path and allow_root:
        return DOCUMENTS_ROOT
    parts = relative_path.split("/")
    if not relative_path or any(part in ("", ".", "..") for part in parts):
        raise ValueError("Invalid document path.")
    target = DOCUMENTS_ROOT.joinpath(*parts)
    if not target.resolve().is_relative_to(DOCUMENTS_ROOT):
        raise ValueError("Invalid document path.")
    current = DOCUMENTS_ROOT
    for part in parts:
        current = current / part
        if current.is_symlink():
            raise ValueError("Symbolic links are not supported in document storage.")
    return target


def move_document(source_path, destination_folder):
    source = documents_path(source_path)
    destination = documents_path(destination_folder, allow_root=True)
    if not source.is_file():
        raise FileNotFoundError("Document not found.")
    if not destination.is_dir():
        raise FileNotFoundError("The destination document folder does not exist.")

    destination_path = f"{destination_folder}/{source.name}" if destination_folder else source.name
    if destination_path == source_path:
        raise ValueError("The document is already in this folder.")
    target = documents_path(destination_path)
    if target.exists():
        raise FileExistsError("A document with that name already exists in the destination folder.")

    target_created = False
    try:
        with source.open("rb") as source_file, target.open("xb") as target_file:
            target_created = True
            shutil.copyfileobj(source_file, target_file)
        source.unlink()
    except OSError:
        if target_created:
            try:
                target.unlink()
            except OSError:
                logging.exception("Could not remove a partial document after a failed move.")
        raise

    return destination_path


def create_blank_docx():
    parts = {
        "[Content_Types].xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>""",
        "_rels/.rels": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>""",
        "word/document.xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p/>
    <w:sectPr/>
  </w:body>
</w:document>""",
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for path, content in parts.items():
            archive.writestr(path, content)
    return buffer.getvalue()


def create_blank_xlsx():
    buffer = io.BytesIO()
    workbook = xlsxwriter.Workbook(buffer, {"in_memory": True})
    workbook.add_worksheet("Sheet1")
    workbook.close()
    return buffer.getvalue()


def create_blank_collabora_document(document_format):
    if document_format == "docx":
        return create_blank_docx()
    if document_format == "xlsx":
        return create_blank_xlsx()
    if document_format == "pptx":
        presentation = Presentation()
        presentation.slides.add_slide(presentation.slide_layouts[6])
        buffer = io.BytesIO()
        presentation.save(buffer)
        return buffer.getvalue()
    raise ValueError("Choose a supported Collabora document type.")


def collabora_configuration():
    if not COLLABORA_URL:
        return {"enabled": False, "message": "Collabora editing is not configured."}
    if not WOPI_BASE_URL:
        return {"enabled": False, "message": "Set WOPI_BASE_URL to an address Collabora can reach."}
    if len(WOPI_SECRET) < 32:
        return {"enabled": False, "message": "Set WOPI_SECRET to a random secret of at least 32 characters."}
    for label, value in (
        ("Collabora server URL", COLLABORA_URL),
        ("WOPI base URL", WOPI_BASE_URL),
    ):
        parsed = urlsplit(value)
        if (
            parsed.scheme != "https"
            or not parsed.netloc
            or parsed.query
            or parsed.fragment
            or parsed.username
            or parsed.password
        ):
            return {"enabled": False, "message": f"{label} must be a valid HTTPS URL."}
    return {"enabled": True, "message": ""}


def public_collabora_settings():
    configuration = collabora_configuration()
    return {
        "collaboraUrl": COLLABORA_URL,
        "wopiBaseUrl": WOPI_BASE_URL,
        "secretConfigured": bool(WOPI_SECRET),
        **configuration,
    }


def validate_collabora_settings(data):
    settings = {}
    for field, key in (
        ("collaboraUrl", "Collabora URL"),
        ("wopiBaseUrl", "WOPI base URL"),
    ):
        value = data.get(field, "")
        if not isinstance(value, str):
            raise ValueError(f"{key} must be a string.")
        value = value.strip().rstrip("/")
        if len(value) > 2048:
            raise ValueError(f"{key} must be 2048 characters or fewer.")
        if value:
            try:
                parsed = urlsplit(value)
                parsed.port
            except ValueError as error:
                raise ValueError(f"{key} must be a valid HTTP or HTTPS URL.") from error
            if (
                parsed.scheme != "https"
                or not parsed.netloc
                or parsed.query
                or parsed.fragment
                or parsed.username
                or parsed.password
            ):
                raise ValueError(f"{key} must be a valid HTTPS URL.")
        settings[field] = value

    secret = data.get("secret", "")
    clear_secret = data.get("clearSecret", False)
    if not isinstance(secret, str):
        raise ValueError("WOPI secret must be a string.")
    if not isinstance(clear_secret, bool):
        raise ValueError("clearSecret must be a boolean.")
    secret = secret.strip()
    if len(secret) > 4096:
        raise ValueError("WOPI secret must be 4096 characters or fewer.")
    if secret and len(secret) < 32:
        raise ValueError("WOPI secret must be at least 32 characters.")
    if secret and clear_secret:
        raise ValueError("Enter a new WOPI secret or choose to clear the saved one, not both.")
    settings["secret"] = secret
    settings["clearSecret"] = clear_secret
    return settings


def save_collabora_settings(data):
    global COLLABORA_URL, WOPI_BASE_URL, WOPI_SECRET

    settings = validate_collabora_settings(data)
    collabora_url = settings["collaboraUrl"]
    wopi_base_url = settings["wopiBaseUrl"]
    secret = "" if settings["clearSecret"] else settings["secret"] or WOPI_SECRET

    with closing(connect_database()) as connection:
        with connection:
            connection.executemany(
                """
                INSERT INTO app_metadata (name, value) VALUES (?, ?)
                ON CONFLICT(name) DO UPDATE SET value = excluded.value
                """,
                [
                    ("collabora_url", collabora_url),
                    ("wopi_base_url", wopi_base_url),
                    ("wopi_secret", encrypt_wopi_secret(secret)),
                ],
            )

    COLLABORA_URL = collabora_url
    WOPI_BASE_URL = wopi_base_url
    WOPI_SECRET = secret
    COLLABORA_ACTION_CACHE.clear()
    return public_collabora_settings()


def test_collabora_connection():
    settings = validate_collabora_settings(
        {
            "collaboraUrl": COLLABORA_URL,
            "wopiBaseUrl": WOPI_BASE_URL,
            "secret": "",
            "clearSecret": False,
        }
    )
    if not settings["collaboraUrl"]:
        raise ValueError("Save a Collabora server URL before testing the connection.")

    discovery_url = f"{settings['collaboraUrl']}/hosting/discovery"
    request = Request(discovery_url, headers={"User-Agent": "Fieldnotes"})
    with build_opener().open(request, timeout=10) as response:
        discovery = response.read(MAX_COLLABORA_DISCOVERY_SIZE + 1)
    if len(discovery) > MAX_COLLABORA_DISCOVERY_SIZE:
        raise ValueError("Collabora discovery response is too large.")

    root = ElementTree.fromstring(discovery)
    capabilities, capabilities_message = read_collabora_capabilities(
        settings["collaboraUrl"]
    )
    supports_docx = any(
        action.tag.rsplit("}", 1)[-1] == "action"
        and action.get("ext", "").lower() == "docx"
        and action.get("name") == "edit"
        and bool(action.get("urlsrc"))
        for action in root.iter()
    )
    return {
        "reachable": True,
        "productName": capability_text(
            capabilities, "productName", root.get("productName", "Collabora Online")
        ),
        "productVersion": capability_text(
            capabilities, "productVersion", root.get("productVersion", "")
        ),
        "productVersionHash": capability_text(
            capabilities, "productVersionHash", root.get("productVersionHash", "")
        ),
        "capabilitiesMessage": capabilities_message,
        "browserUrl": settings["collaboraUrl"],
        "wopiBaseUrl": settings["wopiBaseUrl"],
        "supportsDocx": supports_docx,
    }


def read_collabora_capabilities(collabora_url):
    request = Request(
        f"{collabora_url}/hosting/capabilities",
        headers={"User-Agent": "Fieldnotes"},
    )
    try:
        with build_opener().open(request, timeout=10) as response:
            body = response.read(MAX_COLLABORA_CAPABILITIES_SIZE + 1)
    except HTTPError as error:
        return {}, f"Capabilities endpoint returned HTTP {error.code}; version details unavailable."
    except (URLError, OSError):
        return {}, "Could not read the capabilities endpoint; version details unavailable."

    if len(body) > MAX_COLLABORA_CAPABILITIES_SIZE:
        return {}, "Capabilities response is too large; version details unavailable."
    try:
        capabilities = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return {}, "Collabora returned invalid capabilities data; version details unavailable."
    if not isinstance(capabilities, dict):
        return {}, "Collabora returned unexpected capabilities data; version details unavailable."
    return capabilities, ""


def capability_text(capabilities, name, fallback=""):
    value = capabilities.get(name, fallback)
    return value[:120] if isinstance(value, str) else fallback[:120]


def document_directory_size(directory):
    total = 0

    def raise_walk_error(error):
        raise error

    for current, directory_names, file_names in os.walk(
        directory, followlinks=False, onerror=raise_walk_error
    ):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names
            if not (current_path / name).is_symlink()
        )
        for name in file_names:
            file_path = current_path / name
            if file_path.is_symlink():
                continue
            if file_path.is_file():
                total += file_path.stat().st_size
    return total


def list_documents(relative_folder):
    folder = documents_path(relative_folder, allow_root=True)
    if not folder.is_dir():
        raise FileNotFoundError("The selected document folder does not exist.")
    folders = []
    files = []
    for entry in folder.iterdir():
        if entry.is_symlink():
            continue
        relative = entry.relative_to(DOCUMENTS_ROOT).as_posix()
        if entry.is_dir():
            folders.append({
                "path": relative,
                "name": entry.name,
                "modified": entry.stat().st_mtime,
                "size": document_directory_size(entry),
            })
        elif entry.is_file():
            extension = entry.suffix.lower()
            files.append({
                "path": relative,
                "name": entry.name,
                "modified": entry.stat().st_mtime,
                "size": entry.stat().st_size,
                "extension": extension,
                "canEdit": extension in COLLABORA_DOCUMENT_EXTENSIONS,
                "preview": "markdown" if extension == ".md" else "pdf" if extension == ".pdf" else "",
            })
    usage = shutil.disk_usage(DOCUMENTS_ROOT)
    return {
        "path": relative_folder,
        "folders": sorted(folders, key=lambda item: item["name"].casefold()),
        "files": sorted(files, key=lambda item: item["name"].casefold()),
        "storage": {
            "directoryBytes": document_directory_size(DOCUMENTS_ROOT),
            "diskTotalBytes": usage.total,
            "diskFreeBytes": usage.free,
        },
        "collabora": collabora_configuration(),
    }


def list_document_folders():
    folders = []

    def raise_walk_error(error):
        raise error

    for current, directory_names, _ in os.walk(
        DOCUMENTS_ROOT, followlinks=False, onerror=raise_walk_error
    ):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names
            if not (current_path / name).is_symlink()
        )
        folders.extend(
            (current_path / name).relative_to(DOCUMENTS_ROOT).as_posix()
            for name in directory_names
        )
    return sorted(folders, key=str.casefold)


def document_id(relative_path):
    return base64.urlsafe_b64encode(relative_path.encode("utf-8")).decode("ascii").rstrip("=")


def document_path_from_id(file_id):
    try:
        padding = "=" * (-len(file_id) % 4)
        relative_path = base64.urlsafe_b64decode(file_id + padding).decode("utf-8")
    except (ValueError, UnicodeDecodeError, binascii.Error) as error:
        raise ValueError("Invalid WOPI file id.") from error
    if document_id(relative_path) != file_id:
        raise ValueError("Invalid WOPI file id.")
    return relative_path


def create_wopi_token(file_id, read_only=False, username=""):
    expires = int(time.time()) + MAX_WOPI_TOKEN_AGE
    payload = base64.urlsafe_b64encode(
        json.dumps(
            {
                "fileId": file_id,
                "expires": expires,
                "nonce": secrets.token_urlsafe(16),
                "readOnly": read_only,
                "username": username,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    ).decode("ascii").rstrip("=")
    signature = hmac.new(WOPI_SECRET.encode("utf-8"), payload.encode("ascii"), hashlib.sha256).digest()
    return f"{payload}.{base64.urlsafe_b64encode(signature).decode('ascii').rstrip('=')}", expires


def decode_valid_wopi_token(file_id, token):
    try:
        payload, supplied_signature = token.split(".", 1)
        signature = hmac.new(
            WOPI_SECRET.encode("utf-8"), payload.encode("ascii"), hashlib.sha256
        ).digest()
        expected_signature = base64.urlsafe_b64encode(signature).decode("ascii").rstrip("=")
        if not hmac.compare_digest(supplied_signature, expected_signature):
            return None
        decoded = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        token_data = json.loads(decoded.decode("utf-8"))
        if not isinstance(token_data, dict):
            return None
        is_valid = (
            token_data.get("fileId") == file_id
            and isinstance(token_data.get("expires"), int)
            and int(time.time()) <= token_data["expires"]
            and type(token_data.get("readOnly", False)) is bool
            and isinstance(token_data.get("username", ""), str)
        )
        return token_data if is_valid else None
    except (ValueError, UnicodeDecodeError, binascii.Error, json.JSONDecodeError):
        return None


def collabora_action(extension, action_name):
    cache_key = (extension, action_name)
    cached = COLLABORA_ACTION_CACHE.get(cache_key)
    if cached:
        return cached
    discovery_url = f"{COLLABORA_URL}/hosting/discovery"
    request = Request(discovery_url, headers={"User-Agent": "Fieldnotes"})
    with build_opener().open(request, timeout=10) as response:
        discovery = response.read(MAX_COLLABORA_DISCOVERY_SIZE + 1)
    if len(discovery) > MAX_COLLABORA_DISCOVERY_SIZE:
        raise ValueError("Collabora discovery response is too large.")
    root = ElementTree.fromstring(discovery)
    edit_fallback_url = ""
    for action in root.iter():
        if (
            action.tag.rsplit("}", 1)[-1] == "action"
            and action.get("ext", "").lower() == extension.lstrip(".").lower()
        ):
            url = action.get("urlsrc")
            if url and action.get("name") == action_name:
                COLLABORA_ACTION_CACHE[cache_key] = url
                return url
            if url and action_name == "view" and action.get("name") == "edit":
                edit_fallback_url = url
    if edit_fallback_url:
        COLLABORA_ACTION_CACHE[cache_key] = edit_fallback_url
        return edit_fallback_url
    action_label = "editing" if action_name == "edit" else "viewing"
    raise ValueError(f"Collabora does not support {action_label} this file type.")


def class_notes_folder_name(class_name):
    folder_name = re.sub(r"[\\/\x00-\x1f]+", " - ", class_name)
    folder_name = re.sub(r"\s+", " ", folder_name).strip()
    if not folder_name or folder_name in (".", ".."):
        raise ValueError("Class name must be suitable for a notes folder.")
    return folder_name


def note_image_directory(relative_path):
    note = notes_path(relative_path)
    if note.suffix.lower() != ".md" or not note.is_file():
        raise FileNotFoundError("Markdown note not found.")
    image_root = note.parent / NOTE_IMAGE_DIRECTORY
    note_images = image_root / hashlib.sha256(relative_path.encode("utf-8")).hexdigest()
    if image_root.is_symlink() or note_images.is_symlink():
        raise ValueError("Symbolic links are not supported in the notes folder.")
    if not note_images.resolve().is_relative_to(NOTES_ROOT):
        raise ValueError("Invalid notes path.")
    return note_images


def move_note(source_path, destination_folder):
    source = notes_path(source_path)
    destination = notes_path(destination_folder, allow_root=True)
    if source.suffix.lower() != ".md" or not source.is_file():
        raise FileNotFoundError("Markdown note not found.")
    if not destination.is_dir():
        raise FileNotFoundError("The destination notes folder does not exist.")

    destination_path = f"{destination_folder}/{source.name}" if destination_folder else source.name
    if destination_path == source_path:
        raise ValueError("The note is already in this folder.")
    target = notes_path(destination_path)
    if target.exists():
        raise FileExistsError("A note with that name already exists in the destination folder.")

    content = source.read_text(encoding="utf-8")
    content = normalize_note_image_markup(content)
    content = rewrite_note_image_paths(content, source_path, destination_path)

    source_images = note_image_directory(source_path)
    destination_image_root = target.parent / NOTE_IMAGE_DIRECTORY
    destination_images = destination_image_root / hashlib.sha256(destination_path.encode("utf-8")).hexdigest()
    moved_images = False
    created_image_root = False
    target_created = False
    try:
        if source_images.exists():
            if destination_image_root.is_symlink():
                raise ValueError("Symbolic links are not supported in the notes folder.")
            if destination_images.exists() or destination_images.is_symlink():
                raise FileExistsError("Image data already exists for a note in the destination folder.")
            if not destination_image_root.exists():
                destination_image_root.mkdir()
                created_image_root = True
            source_images.rename(destination_images)
            moved_images = True
        with target.open("x", encoding="utf-8", newline="\n") as note_file:
            target_created = True
            note_file.write(content)
        source.unlink()
    except OSError:
        if target_created:
            try:
                target.unlink()
            except OSError:
                logging.exception("Could not remove a partial note after a failed move.")
        if moved_images:
            try:
                destination_images.rename(source_images)
            except OSError:
                logging.exception("Could not restore note images after a failed move.")
        if created_image_root:
            try:
                destination_image_root.rmdir()
            except OSError:
                logging.exception("Could not remove an empty note image folder after a failed move.")
        raise

    return destination_path, content


def rewrite_note_image_paths(content, source_path, destination_path):
    def update_note_image_path(match):
        image_url = match.group(0)
        parts = urlsplit(image_url)
        if parts.path != "/api/notes/images":
            return image_url
        query = parse_qs(parts.query, keep_blank_values=True)
        if query.get("path") != [source_path]:
            return image_url
        query["path"] = [destination_path]
        return urlunsplit(("", "", parts.path, urlencode(query, doseq=True), ""))

    return re.sub(r"/api/notes/images\?[^\s)>]+", update_note_image_path, content)


def normalize_note_image_markup(content):
    def normalize_image_tag(match):
        quote = match.group(1)
        src = unescape(match.group(2))
        src = src.replace("&amp%3B", "&").replace("%22", "").replace("%26", "&")
        parts = urlsplit(src)
        if parts.path != "/api/notes/images":
            return match.group(0)
        query = parse_qs(parts.query, keep_blank_values=True)
        relative_path = query.get("path", [""])[0]
        image_name = query.get("name", [""])[0]
        if not relative_path or not NOTE_IMAGE_NAME.fullmatch(image_name):
            return match.group(0)
        normalized_src = f"/api/notes/images?{urlencode({'path': relative_path, 'name': image_name})}"
        escaped_src = normalized_src.replace("&", "&amp;").replace('"', "&quot;")
        return match.group(0).replace(match.group(2), escaped_src)

    content = re.sub(
        r"<img\b[^>]*\bsrc\s*=\s*(?P<quote>[\"'])(?P<src>[^\"']*)(?P=quote)[^>]*>",
        normalize_image_tag,
        content,
        flags=re.IGNORECASE,
    )
    return content


def move_notes_folder(source_path, destination_folder, destination_name=None):
    source = notes_path(source_path)
    destination = notes_path(destination_folder, allow_root=True)
    if not source.is_dir():
        raise FileNotFoundError("The class notes folder does not exist.")
    if not destination.is_dir():
        raise FileNotFoundError("The destination notes folder does not exist.")

    folder_name = destination_name or source.name
    notes_path(folder_name)
    if "/" in folder_name:
        raise ValueError("The destination folder name must be a single path segment.")
    destination_path = f"{destination_folder}/{folder_name}" if destination_folder else folder_name
    target = notes_path(destination_path)
    if target.exists():
        raise FileExistsError("A notes folder with that name already exists in the destination.")

    note_moves = []
    existing_image_entries = set()
    source_image_hashes = set()
    for current, directory_names, file_names in os.walk(source, followlinks=False):
        current_path = Path(current)
        for directory_name in directory_names:
            if (current_path / directory_name).is_symlink():
                raise ValueError("Symbolic links are not supported in the notes folder.")
            if directory_name == NOTE_IMAGE_DIRECTORY:
                image_root = current_path / directory_name
                for child in image_root.iterdir():
                    if child.is_symlink():
                        raise ValueError("Symbolic links are not supported in the notes folder.")
                    existing_image_entries.add(child.name)
        directory_names[:] = [
            name for name in directory_names if name != NOTE_IMAGE_DIRECTORY
        ]
        for file_name in file_names:
            file_path = current_path / file_name
            if file_path.is_symlink():
                raise ValueError("Symbolic links are not supported in the notes folder.")
            relative_path = file_path.relative_to(source)
            if NOTE_IMAGE_DIRECTORY in relative_path.parts:
                continue
            if file_path.suffix.lower() != ".md":
                continue
            old_note_path = f"{source_path}/{relative_path.as_posix()}"
            new_note_path = f"{destination_path}/{relative_path.as_posix()}"
            old_images = hashlib.sha256(old_note_path.encode("utf-8")).hexdigest()
            new_images = hashlib.sha256(new_note_path.encode("utf-8")).hexdigest()
            if (file_path.parent / NOTE_IMAGE_DIRECTORY / old_images).is_dir():
                source_image_hashes.add(old_images)
            note_moves.append((relative_path, old_note_path, new_note_path, old_images, new_images))

    for _, _, _, _, new_images in note_moves:
        if new_images in existing_image_entries and new_images not in source_image_hashes:
            raise FileExistsError("Image data already exists for a note in the destination folder.")

    original_contents = {
        old_note_path: (source / relative_path).read_text(encoding="utf-8")
        for relative_path, old_note_path, _, _, _ in note_moves
    }
    rewritten_contents = {
        old_note_path: rewrite_note_image_paths(
            normalize_note_image_markup(original_contents[old_note_path]),
            old_note_path,
            new_note_path,
        )
        for _, old_note_path, new_note_path, _, _ in note_moves
    }

    source.rename(target)
    moved_images = []
    finalized_images = []
    updated_notes = []
    try:
        for relative_path, old_note_path, new_note_path, old_images, new_images in note_moves:
            note_parent = target / relative_path.parent
            image_root = note_parent / NOTE_IMAGE_DIRECTORY
            old_image_path = image_root / old_images
            if old_image_path.exists():
                temporary_image_path = image_root / f".moving-{uuid.uuid4().hex}"
                old_image_path.rename(temporary_image_path)
                moved_images.append((temporary_image_path, image_root / new_images, old_image_path))
        for temporary_image_path, new_image_path, old_image_path in moved_images:
            temporary_image_path.rename(new_image_path)
            finalized_images.append((new_image_path, old_image_path))
        for relative_path, old_note_path, _, _, _ in note_moves:
            new_note_file = target / relative_path
            new_note_file.write_text(rewritten_contents[old_note_path], encoding="utf-8", newline="\n")
            updated_notes.append(new_note_file)
    except OSError:
        for note_file in updated_notes:
            old_note_path = next(
                old_path for rel_path, old_path, _, _, _ in note_moves
                if target / rel_path == note_file
            )
            try:
                note_file.write_text(original_contents[old_note_path], encoding="utf-8", newline="\n")
            except OSError:
                logging.exception("Could not restore a note after a failed folder move.")
        for current_image_path, old_image_path in reversed(finalized_images):
            try:
                if current_image_path.exists():
                    current_image_path.rename(old_image_path)
            except OSError:
                logging.exception("Could not restore note images after a failed folder move.")
        for temporary_image_path, _, old_image_path in reversed(moved_images[len(finalized_images):]):
            try:
                if temporary_image_path.exists():
                    temporary_image_path.rename(old_image_path)
            except OSError:
                logging.exception("Could not restore staged note images after a failed folder move.")
        try:
            target.rename(source)
        except OSError:
            logging.exception("Could not restore the notes folder after a failed move.")
        raise

    return destination_path


def get_workspace_revision(connection):
    row = connection.execute(
        "SELECT value FROM app_metadata WHERE name = 'revision'"
    ).fetchone()
    return int(row["value"]) if row else 1


def increment_workspace_revision(connection):
    revision = get_workspace_revision(connection) + 1
    connection.execute(
        "INSERT INTO app_metadata (name, value) VALUES ('revision', ?) "
        "ON CONFLICT(name) DO UPDATE SET value = excluded.value",
        (str(revision),),
    )
    return revision


def set_class_archived(class_id, archived):
    class_id = required_text(class_id, "Class id")
    if type(archived) is not bool:
        raise ValueError("Archived must be true or false.")

    connection = connect_database()
    created_archive_root = False
    moved_folder = ""
    original_folder = ""
    try:
        row = connection.execute(
            "SELECT name, notes_folder, archived FROM classes WHERE id = ?",
            (class_id,),
        ).fetchone()
        if row is None:
            raise FileNotFoundError("Class not found.")
        if bool(row["archived"]) == archived:
            return read_workspace()

        original_folder = row["notes_folder"] or class_notes_folder_name(row["name"])
        archive_folder_name = class_notes_folder_name(row["name"])
        if archived and original_folder.lower() == "archived":
            raise FileExistsError("Rename this class before archiving because its notes folder is named Archived.")
        source_folder = f"Archived/{archive_folder_name}" if not archived else original_folder
        destination_parent = "" if not archived else "Archived"
        destination_name = original_folder if not archived else archive_folder_name

        moved_folder = ""
        source_path = notes_path(source_folder)
        old_prefix = source_folder
        new_prefix = source_folder
        if source_path.is_dir():
            if archived:
                archive_root = notes_path("Archived")
                if not archive_root.exists():
                    archive_root.mkdir()
                    created_archive_root = True
                elif not archive_root.is_dir():
                    raise FileExistsError("A note file named Archived already exists.")

            moved_folder = move_notes_folder(source_folder, destination_parent, destination_name)
            new_prefix = moved_folder

        def move_pinned_path(path):
            if path == old_prefix:
                return new_prefix
            if path.startswith(f"{old_prefix}/"):
                return f"{new_prefix}{path[len(old_prefix):]}"
            return path

        with connection:
            metadata = {
                item["name"]: item["value"]
                for item in connection.execute(
                    "SELECT name, value FROM app_metadata WHERE name IN ('pinned_notes', 'pinned_note_folders')"
                )
            }
            pinned_notes = [
                move_pinned_path(path)
                for path in json.loads(metadata.get("pinned_notes", "[]"))
            ]
            pinned_folders = [
                move_pinned_path(path)
                for path in json.loads(metadata.get("pinned_note_folders", "[]"))
            ]
            connection.execute(
                "UPDATE classes SET archived = ? WHERE id = ?",
                (int(archived), class_id),
            )
            connection.executemany(
                """
                INSERT INTO app_metadata (name, value) VALUES (?, ?)
                ON CONFLICT(name) DO UPDATE SET value = excluded.value
                """,
                [
                    ("pinned_notes", json.dumps(pinned_notes, ensure_ascii=False)),
                    ("pinned_note_folders", json.dumps(pinned_folders, ensure_ascii=False)),
                ],
            )
            increment_workspace_revision(connection)
    except Exception:
        if moved_folder:
            source_parent = source_folder.rpartition("/")[0]
            source_name = source_folder.rsplit("/", 1)[-1]
            try:
                move_notes_folder(moved_folder, source_parent, source_name)
            except Exception:
                logging.exception("Could not restore a class notes folder after archive failed.")
        if created_archive_root:
            try:
                notes_path("Archived").rmdir()
            except OSError:
                logging.exception("Could not remove the empty archive folder after archive failed.")
        raise
    finally:
        connection.close()

    return read_workspace()


def valid_note_image(content_type, image_data):
    image_type = NOTE_IMAGE_TYPES.get(content_type)
    if not image_type:
        return False
    _, signature = image_type
    if content_type == "image/webp":
        return len(image_data) >= 12 and image_data[:4] == signature and image_data[8:12] == b"WEBP"
    return image_data.startswith(signature)


def quiz_assets_directory(quiz_id):
    normalized_id = required_text(quiz_id, "Quiz id")
    slug = re.sub(r"[^A-Za-z0-9._-]+", "-", normalized_id).strip("-._").lower() or "quiz"
    folder_name = f"{slug}-{hashlib.sha256(normalized_id.encode('utf-8')).hexdigest()[:10]}"
    directory = QUIZ_ASSET_PATH / folder_name
    if directory.is_symlink() or QUIZ_ASSET_PATH.is_symlink():
        raise ValueError("Symbolic links are not supported in quiz storage.")
    if not directory.resolve().is_relative_to(QUIZ_ASSET_PATH):
        raise ValueError("Invalid quiz storage path.")
    return directory


def normalize_quiz_image_reference(value, field):
    if not isinstance(value, str):
        raise ValueError(f"{field} must be a non-empty string.")
    normalized = value.replace("\\", "/").strip().lstrip("/")
    if not normalized:
        raise ValueError(f"{field} must be a non-empty string.")
    if "\0" in normalized:
        raise ValueError(f"{field} contains invalid characters.")
    parts = normalized.split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise ValueError(f"{field} must be a relative path under images/.")
    return "/".join(parts)


def validate_saved_quiz_answer(value, question, field):
    if question.get("type") == "multiple-select":
        if (
            not isinstance(value, list)
            or any(not isinstance(item, str) or item not in question.get("options", []) for item in value)
            or len(set(value)) != len(value)
        ):
            raise ValueError(f"{field} must be an array of unique selected options.")
        return
    required_text(value, field, allow_empty=True)


def validate_quiz_question(question, *, allow_empty_text):
    if not isinstance(question, dict):
        raise ValueError("Each question must be an object.")
    if question.get("type") not in {"multiple-choice", "multiple-select", "boolean", "short-answer"}:
        raise ValueError("Question type is not available.")
    required_text(question.get("text", ""), "Question text", allow_empty=allow_empty_text)
    required_text(question.get("explanation", ""), "Question explanation", allow_empty=True)
    required_text(question.get("reviewPrompt", ""), "Question review prompt", allow_empty=True)
    options = question.get("options", [])
    if not isinstance(options, list) or any(not isinstance(option, str) for option in options):
        raise ValueError("Question options must be an array of strings.")
    answer = question.get("answer", "")
    if not isinstance(answer, str) and not (
        isinstance(answer, list) and all(isinstance(item, str) for item in answer)
    ):
        raise ValueError("Question answers must be strings or an array of strings.")
    if "manualReview" in question and type(question["manualReview"]) is not bool:
        raise ValueError("Question manualReview must be true or false.")
    if question.get("type") == "multiple-select" and not allow_empty_text:
        if len(options) < 2 or len(set(options)) != len(options):
            raise ValueError("Select-all-that-apply questions need at least two unique options.")
        if question.get("manualReview") is not True:
            if (
                not isinstance(answer, list)
                or not answer
                or len(set(answer)) != len(answer)
                or any(item not in options for item in answer)
            ):
                raise ValueError("Select-all-that-apply answers must be a non-empty array of unique options.")
    if "image" in question:
        normalize_quiz_image_reference(question["image"], "Question image")
        required_text(
            question.get("imageAlt", ""),
            "Question imageAlt",
            allow_empty=allow_empty_text,
        )
    elif "imageAlt" in question and question["imageAlt"] not in ("", None):
        raise ValueError("Question imageAlt requires a matching image path.")


def read_quiz_package_from_bytes(payload):
    try:
        archive = zipfile.ZipFile(io.BytesIO(payload))
    except zipfile.BadZipFile as error:
        raise ValueError("The .quiz file is not a valid ZIP archive.") from error
    with archive:
        file_names = [name for name in archive.namelist() if not name.endswith("/")]
        if "quiz.json" not in file_names:
            raise ValueError("The .quiz package must include quiz.json at the root.")
        if len(file_names) > 500:
            raise ValueError("The .quiz package contains too many files.")
        try:
            quiz_data = json.loads(archive.read("quiz.json").decode("utf-8"))
        except KeyError as error:
            raise ValueError("The .quiz package is missing quiz.json.") from error
        except UnicodeDecodeError as error:
            raise ValueError("quiz.json must be UTF-8 encoded.") from error
        except json.JSONDecodeError as error:
            raise ValueError("quiz.json is not valid JSON.") from error
        if not isinstance(quiz_data, dict):
            raise ValueError("quiz.json must be a JSON object.")

        images = {}
        for file_name in file_names:
            normalized = file_name.replace("\\", "/")
            if normalized == "quiz.json":
                continue
            parts = normalized.split("/")
            if any(part in ("", ".", "..") for part in parts):
                raise ValueError("The .quiz package contains an invalid file path.")
            if parts[0] != QUIZ_IMAGE_DIRECTORY:
                raise ValueError("Only quiz.json and files under images/ are allowed in .quiz packages.")
            relative = "/".join(parts[1:])
            if not relative:
                continue
            images[relative] = archive.read(file_name)
        return quiz_data, images


def build_quiz_package(quiz):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("quiz.json", f"{json.dumps(quiz, ensure_ascii=False, indent=2)}\n")
        image_directory = quiz_assets_directory(quiz["id"]) / QUIZ_IMAGE_DIRECTORY
        if image_directory.exists():
            for path in sorted(image_directory.rglob("*")):
                if path.is_dir() or path.is_symlink():
                    continue
                relative = path.relative_to(image_directory).as_posix()
                archive.write(path, f"{QUIZ_IMAGE_DIRECTORY}/{relative}")
    return buffer.getvalue()


def save_quiz_package_images(quiz_id, images):
    directory = quiz_assets_directory(quiz_id)
    if directory.exists():
        shutil.rmtree(directory)
    if not images:
        return
    image_root = directory / QUIZ_IMAGE_DIRECTORY
    image_root.mkdir(parents=True, exist_ok=True)
    for relative, image_bytes in images.items():
        normalized = normalize_quiz_image_reference(relative, "Question image")
        target = image_root.joinpath(*normalized.split("/"))
        if target.is_symlink():
            raise ValueError("Symbolic links are not supported in quiz storage.")
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("wb") as file:
            file.write(image_bytes)


def store_quiz_image(quiz_id, image_data, content_type):
    if not valid_note_image(content_type, image_data):
        raise ValueError("Choose a valid PNG, JPEG, GIF, WebP, or BMP image.")
    directory = quiz_assets_directory(quiz_id)
    image_root = directory / QUIZ_IMAGE_DIRECTORY
    image_root.mkdir(parents=True, exist_ok=True)
    if (
        directory.is_symlink()
        or image_root.is_symlink()
        or not image_root.resolve().is_relative_to(directory.resolve())
    ):
        raise ValueError("Invalid quiz image directory.")
    extension, _ = NOTE_IMAGE_TYPES[content_type]
    image_name = f"{uuid.uuid4().hex}{extension}"
    with (image_root / image_name).open("xb") as image_file:
        image_file.write(image_data)
    return image_name


def read_quiz_image_bytes(quiz_id, image_name):
    normalized = normalize_quiz_image_reference(image_name, "Question image name")
    image = quiz_assets_directory(quiz_id) / QUIZ_IMAGE_DIRECTORY / Path(*normalized.split("/"))
    if image.is_symlink():
        raise ValueError("Symbolic links are not supported in quiz storage.")
    resolved = image.resolve()
    expected_root = (quiz_assets_directory(quiz_id) / QUIZ_IMAGE_DIRECTORY).resolve()
    if not resolved.is_relative_to(expected_root):
        raise ValueError("Invalid quiz image path.")
    return image.read_bytes(), image.suffix.lower()


def list_notes():
    folders = []
    files = []
    for current, directory_names, file_names in os.walk(NOTES_ROOT, followlinks=False):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names
            if name != NOTE_IMAGE_DIRECTORY and not (current_path / name).is_symlink()
        )
        for name in directory_names:
            folders.append((current_path / name).relative_to(NOTES_ROOT).as_posix())
        for name in file_names:
            path = current_path / name
            if path.suffix.lower() != ".md" or path.is_symlink():
                continue
            relative = path.relative_to(NOTES_ROOT).as_posix()
            files.append(
                {
                    "path": relative,
                    "name": path.stem,
                    "modified": path.stat().st_mtime,
                }
            )
    return {"folders": folders, "files": sorted(files, key=lambda item: item["path"].casefold())}


def search_notes(query, folder):
    scope = notes_path(folder, allow_root=True)
    if not scope.is_dir():
        raise FileNotFoundError("The selected notes folder does not exist.")
    terms = [term.casefold() for term in query.split()]
    if not terms:
        raise ValueError("Enter one or more search terms.")
    if len(query) > MAX_SEARCH_QUERY_LENGTH:
        raise ValueError(f"Search is limited to {MAX_SEARCH_QUERY_LENGTH} characters.")

    results = []

    def raise_walk_error(error):
        raise error

    for current, directory_names, file_names in os.walk(scope, followlinks=False, onerror=raise_walk_error):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names
            if name != NOTE_IMAGE_DIRECTORY and not (current_path / name).is_symlink()
        )
        for name in file_names:
            path = current_path / name
            if path.suffix.lower() != ".md" or path.is_symlink():
                continue
            content = path.read_text(encoding="utf-8")
            folded_content = content.casefold()
            if not all(term in folded_content for term in terms):
                continue
            matched_lines = [
                {"line": index, "text": line.strip()[:240]}
                for index, line in enumerate(content.splitlines(), start=1)
                if any(term in line.casefold() for term in terms)
            ][:3]
            results.append(
                {
                    "path": path.relative_to(NOTES_ROOT).as_posix(),
                    "name": path.stem,
                    "matches": matched_lines,
                }
            )
    results.sort(key=lambda item: item["path"].casefold())
    return {"query": query, "folder": folder, "results": results}


def search_documents(query):
    terms = [term.casefold() for term in query.split()]
    if not terms:
        raise ValueError("Enter one or more search terms.")
    if len(query) > MAX_SEARCH_QUERY_LENGTH:
        raise ValueError(f"Search is limited to {MAX_SEARCH_QUERY_LENGTH} characters.")

    results = []
    result_count = 0

    def raise_walk_error(error):
        raise error

    for current, directory_names, file_names in os.walk(
        DOCUMENTS_ROOT, followlinks=False, onerror=raise_walk_error
    ):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names
            if not (current_path / name).is_symlink()
        )
        for name in file_names:
            path = current_path / name
            if path.is_symlink() or not all(term in name.casefold() for term in terms):
                continue
            result_count += 1
            relative = path.relative_to(DOCUMENTS_ROOT).as_posix()
            extension = path.suffix.lower()
            results.append({
                "path": relative,
                "name": path.name,
                "modified": path.stat().st_mtime,
                "size": path.stat().st_size,
                "extension": extension,
                "canEdit": extension in COLLABORA_DOCUMENT_EXTENSIONS,
                "preview": "markdown" if extension == ".md" else "pdf" if extension == ".pdf" else "",
            })
            if len(results) > 100:
                results.sort(key=lambda item: item["path"].casefold())
                results.pop()
    results.sort(key=lambda item: item["path"].casefold())
    return {
        "query": query,
        "results": results,
        "truncated": result_count > 100,
        "collabora": collabora_configuration(),
    }


def connect_database():
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


AUTH_SESSION_DAYS = 30
AUTH_PASSWORD_ITERATIONS = 600_000
AUTH_PASSWORD_PATTERN = re.compile(
    r"^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$"
)
AUTH_USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_-]{3,32}$")


def validate_auth_username(username):
    if not isinstance(username, str):
        raise ValueError("Username must be a string.")
    username = username.strip()
    if not AUTH_USERNAME_PATTERN.fullmatch(username):
        raise ValueError(
            "Username must be 3–32 characters and use only letters, numbers, "
            "underscores, or hyphens."
        )
    return username.lower()


def hash_password(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        AUTH_PASSWORD_ITERATIONS,
    )
    return (
        f"pbkdf2_sha256${AUTH_PASSWORD_ITERATIONS}"
        f"${base64.b64encode(salt).decode('ascii')}"
        f"${base64.b64encode(digest).decode('ascii')}"
    )


def verify_password(password, stored_hash):
    try:
        algorithm, iterations_text, salt_text, digest_text = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        iterations = int(iterations_text)
        salt = base64.b64decode(salt_text, validate=True)
        expected = base64.b64decode(digest_text, validate=True)
    except (ValueError, binascii.Error):
        return False
    actual = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(actual, expected)


def auth_account():
    with closing(connect_database()) as connection:
        return connection.execute(
            "SELECT id, username, password_hash FROM auth_accounts WHERE id = 1"
        ).fetchone()


def wopi_secret_cipher():
    WOPI_SECRET_KEY_PATH.parent.mkdir(parents=True, exist_ok=True)
    if WOPI_SECRET_KEY_PATH.exists():
        key = WOPI_SECRET_KEY_PATH.read_bytes().strip()
    else:
        key = Fernet.generate_key()
        WOPI_SECRET_KEY_PATH.write_bytes(key)
        try:
            WOPI_SECRET_KEY_PATH.chmod(0o600)
        except OSError:
            logging.warning("Could not set restricted permissions on the WOPI secret key.")
    return Fernet(key)


def encrypt_wopi_secret(secret):
    if not secret:
        return ""
    return wopi_secret_cipher().encrypt(secret.encode("utf-8")).decode("ascii")


def decrypt_wopi_secret(stored_value):
    if not stored_value:
        return ""
    try:
        return wopi_secret_cipher().decrypt(stored_value.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, UnicodeDecodeError):
        return stored_value


def create_auth_session():
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("ascii")).hexdigest()
    expires_at = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=AUTH_SESSION_DAYS)).isoformat()
    with closing(connect_database()) as connection:
        with connection:
            connection.execute(
                "DELETE FROM auth_sessions WHERE expires_at <= ?",
                (dt.datetime.now(dt.timezone.utc).isoformat(),),
            )
            connection.execute(
                """
                INSERT INTO auth_sessions (token_hash, expires_at)
                VALUES (?, ?)
                """,
                (token_hash, expires_at),
            )
    return token


def destroy_auth_session(token):
    if not token:
        return
    token_hash = hashlib.sha256(token.encode("ascii")).hexdigest()
    with closing(connect_database()) as connection:
        with connection:
            connection.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (token_hash,))


def initialize_vapid_keys():
    global VAPID_PUBLIC_KEY
    VAPID_PRIVATE_KEY_PATH.parent.mkdir(parents=True, exist_ok=True)
    if VAPID_PRIVATE_KEY_PATH.exists():
        private_key = serialization.load_pem_private_key(
            VAPID_PRIVATE_KEY_PATH.read_bytes(), password=None
        )
    else:
        private_key = ec.generate_private_key(ec.SECP256R1())
        key_bytes = private_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        with VAPID_PRIVATE_KEY_PATH.open("xb") as key_file:
            key_file.write(key_bytes)
        VAPID_PRIVATE_KEY_PATH.chmod(0o600)
    if not isinstance(private_key, ec.EllipticCurvePrivateKey) or not isinstance(
        private_key.curve, ec.SECP256R1
    ):
        raise ValueError("The VAPID private key must use the P-256 curve.")
    public_key = private_key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    VAPID_PUBLIC_KEY = base64.urlsafe_b64encode(public_key).rstrip(b"=").decode("ascii")


def parse_iso_date(value, field):
    if not isinstance(value, str):
        raise ValueError(f"{field} must use YYYY-MM-DD format.")
    try:
        parsed = dt.date.fromisoformat(value)
    except ValueError as error:
        raise ValueError(f"{field} must use YYYY-MM-DD format.") from error
    if parsed.isoformat() != value:
        raise ValueError(f"{field} must use YYYY-MM-DD format.")
    return parsed


def validate_calendar_event(data):
    if not isinstance(data, dict):
        raise ValueError("Calendar event must be an object.")
    event_id = data.get("id")
    if event_id is not None:
        required_text(event_id, "Event id")
        if len(event_id) > 100:
            raise ValueError("Event id is too long.")
    title = required_text(data.get("title"), "Event title").strip()
    if len(title) > 100:
        raise ValueError("Event title must be 100 characters or fewer.")
    class_id = required_text(data.get("classId"), "Event classId")
    event_type = data.get("type")
    if not isinstance(event_type, str) or event_type not in EVENT_TYPES:
        raise ValueError("Choose a valid calendar event type.")
    start_date = parse_iso_date(data.get("startDate"), "Start date")
    start_time = data.get("startTime")
    end_time = data.get("endTime")
    if not isinstance(start_time, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", start_time):
        raise ValueError("Start time must use HH:MM in 24-hour time.")
    if not isinstance(end_time, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", end_time):
        raise ValueError("End time must use HH:MM in 24-hour time.")
    if end_time <= start_time:
        raise ValueError("End time must be later than start time.")
    recurrence = data.get("recurrence", "none")
    if not isinstance(recurrence, str) or recurrence not in {"none", "weekly"}:
        raise ValueError("Choose a valid recurrence.")
    recurrence_end_date = data.get("recurrenceEndDate", "")
    if recurrence_end_date:
        recurrence_end = parse_iso_date(recurrence_end_date, "Repeat until")
        if recurrence_end < start_date:
            raise ValueError("Repeat-until date must be on or after the first event.")
    return {
        "id": event_id,
        "title": title,
        "classId": class_id,
        "type": event_type,
        "startDate": start_date.isoformat(),
        "startTime": start_time,
        "endTime": end_time,
        "recurrence": recurrence,
        "recurrenceEndDate": recurrence_end_date,
    }


def list_calendar_events(start_date, end_date):
    start = parse_iso_date(start_date, "Range start")
    end = parse_iso_date(end_date, "Range end")
    if end < start or (end - start).days > 370:
        raise ValueError("Calendar range must be between 1 and 371 days.")
    with closing(connect_database()) as connection:
        rows = connection.execute(
            """
            SELECT e.*, c.name AS class_name, c.color AS class_color
            FROM calendar_events e
            JOIN classes c ON c.id = e.class_id
            WHERE e.start_date <= ?
              AND (e.recurrence = 'weekly' OR e.start_date >= ?)
              AND (e.recurrence_end_date = '' OR e.recurrence_end_date >= ?)
            ORDER BY e.start_date, e.start_time, e.title
            """,
            (end.isoformat(), start.isoformat(), start.isoformat()),
        ).fetchall()
    occurrences = []
    for row in rows:
        first_date = dt.date.fromisoformat(row["start_date"])
        if row["recurrence"] == "weekly":
            latest = min(
                end,
                dt.date.fromisoformat(row["recurrence_end_date"])
                if row["recurrence_end_date"]
                else end,
            )
            candidate = first_date
            if candidate < start:
                weeks = (start - candidate).days // 7
                candidate += dt.timedelta(days=weeks * 7)
                if candidate < start:
                    candidate += dt.timedelta(days=7)
            while candidate <= latest:
                occurrences.append(calendar_occurrence(row, candidate))
                candidate += dt.timedelta(days=7)
        elif start <= first_date <= end:
            occurrences.append(calendar_occurrence(row, first_date))
    return occurrences


def calendar_occurrence(row, event_date):
    return {
        "id": f"{row['id']}@{event_date.isoformat()}",
        "eventId": row["id"],
        "title": row["title"],
        "classId": row["class_id"],
        "className": row["class_name"],
        "classColor": row["class_color"],
        "type": row["event_type"],
        "date": event_date.isoformat(),
        "startDate": row["start_date"],
        "startTime": row["start_time"],
        "endTime": row["end_time"],
        "recurrence": row["recurrence"],
        "recurrenceEndDate": row["recurrence_end_date"],
    }


def initialize_database():
    global COLLABORA_URL, WOPI_BASE_URL, WOPI_SECRET

    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    NOTES_ROOT.mkdir(parents=True, exist_ok=True)
    DOCUMENTS_ROOT.mkdir(parents=True, exist_ok=True)
    with closing(connect_database()) as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS classes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                instructor TEXT NOT NULL DEFAULT '',
                details TEXT NOT NULL DEFAULT '',
                color TEXT NOT NULL DEFAULT '',
                archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
                notes_folder TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS assignments (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                due_date TEXT NOT NULL DEFAULT '',
                done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
                notes TEXT NOT NULL DEFAULT '',
                link TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS quizzes (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quiz_classes (
                quiz_id TEXT PRIMARY KEY,
                class_id TEXT REFERENCES classes(id) ON DELETE SET NULL
            );
            CREATE TABLE IF NOT EXISTS app_metadata (
                name TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS auth_accounts (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                username TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS auth_sessions (
                token_hash TEXT PRIMARY KEY,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quiz_best_results (
                quiz_id TEXT PRIMARY KEY,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quiz_drafts (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS paused_quiz_runs (
                quiz_id TEXT PRIMARY KEY,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS calendar_events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                event_type TEXT NOT NULL,
                start_date TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                recurrence TEXT NOT NULL DEFAULT 'none'
                    CHECK (recurrence IN ('none', 'weekly')),
                recurrence_end_date TEXT NOT NULL DEFAULT ''
            );
            """
        )
        class_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(classes)")
        }
        if "color" not in class_columns:
            with connection:
                connection.execute(
                    "ALTER TABLE classes ADD COLUMN color TEXT NOT NULL DEFAULT ''"
                )
        if "archived" not in class_columns:
            with connection:
                connection.execute(
                    "ALTER TABLE classes ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))"
                )
        if "notes_folder" not in class_columns:
            with connection:
                connection.execute(
                    "ALTER TABLE classes ADD COLUMN notes_folder TEXT NOT NULL DEFAULT ''"
                )
        with connection:
            classes_without_notes_folder = connection.execute(
                "SELECT id, name FROM classes WHERE notes_folder = ''"
            ).fetchall()
            for row in classes_without_notes_folder:
                connection.execute(
                    "UPDATE classes SET notes_folder = ? WHERE id = ?",
                    (class_notes_folder_name(row["name"]), row["id"]),
                )
        assignment_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(assignments)")
        }
        with connection:
            if "notes" not in assignment_columns:
                connection.execute(
                    "ALTER TABLE assignments ADD COLUMN notes TEXT NOT NULL DEFAULT ''"
                )
            if "link" not in assignment_columns:
                connection.execute(
                    "ALTER TABLE assignments ADD COLUMN link TEXT NOT NULL DEFAULT ''"
                )
        with connection:
            connection.execute(
                "DELETE FROM classes WHERE id = ?",
                (LEGACY_DEFAULT_CLASS_ID,),
            )
        seeded_default_quiz = connection.execute(
            "SELECT 1 FROM app_metadata WHERE name = ?",
            ("default_cabling_quiz_seeded",),
        ).fetchone()
        if seeded_default_quiz:
            with connection:
                connection.execute(
                    "DELETE FROM quiz_classes WHERE quiz_id = ?",
                    ("cabling-safety-2026",),
                )
                connection.execute(
                    "DELETE FROM quiz_best_results WHERE quiz_id = ?",
                    ("cabling-safety-2026",),
                )
                connection.execute(
                    "DELETE FROM paused_quiz_runs WHERE quiz_id = ?",
                    ("cabling-safety-2026",),
                )
                connection.execute(
                    "DELETE FROM quizzes WHERE id = ?",
                    ("cabling-safety-2026",),
                )
                connection.execute(
                    "DELETE FROM app_metadata WHERE name = ?",
                    ("default_cabling_quiz_seeded",),
                )
        with connection:
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES ('theme', 'network')"
            )
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES ('browser_storage_migrated', '0')"
            )
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES ('mobile_nav_side', 'right')"
            )
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES (?, ?)",
                ("dashboard_layout", json.dumps(DEFAULT_DASHBOARD_LAYOUT)),
            )
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES ('pinned_notes', '[]')"
            )
            connection.execute(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES ('pinned_note_folders', '[]')"
            )
            connection.executemany(
                "INSERT OR IGNORE INTO app_metadata (name, value) VALUES (?, ?)",
                [
                    ("collabora_url", COLLABORA_URL),
                    ("wopi_base_url", WOPI_BASE_URL),
                    ("wopi_secret", encrypt_wopi_secret(WOPI_SECRET)),
                ],
            )
        collabora_metadata = {
            row["name"]: row["value"]
            for row in connection.execute(
                "SELECT name, value FROM app_metadata WHERE name IN ('collabora_url', 'wopi_base_url', 'wopi_secret')"
            )
        }
        COLLABORA_URL = collabora_metadata.get("collabora_url", "")
        WOPI_BASE_URL = collabora_metadata.get("wopi_base_url", "")
        stored_wopi_secret = collabora_metadata.get("wopi_secret", "")
        WOPI_SECRET = decrypt_wopi_secret(stored_wopi_secret)
        if stored_wopi_secret and WOPI_SECRET == stored_wopi_secret:
            with connection:
                connection.execute(
                    "UPDATE app_metadata SET value = ? WHERE name = 'wopi_secret'",
                    (encrypt_wopi_secret(stored_wopi_secret),),
                )


def read_workspace():
    with closing(connect_database()) as connection:
        classes = [
            {
                "id": row["id"],
                "name": row["name"],
                "instructor": row["instructor"],
                "details": row["details"],
                "color": row["color"] or CLASS_COLORS[index % len(CLASS_COLORS)],
                "archived": bool(row["archived"]),
                "notesFolder": row["notes_folder"],
            }
            for index, row in enumerate(
                connection.execute(
                    "SELECT id, name, instructor, details, color, archived, notes_folder FROM classes ORDER BY rowid"
                )
            )
        ]
        assignments = [
            {
                "id": row["id"],
                "title": row["title"],
                "classId": row["class_id"],
                "dueDate": row["due_date"],
                "done": bool(row["done"]),
                "notes": row["notes"],
                "link": row["link"],
            }
            for row in connection.execute(
                "SELECT id, title, class_id, due_date, done, notes, link FROM assignments ORDER BY rowid"
            )
        ]
        quizzes = [json.loads(row["data"]) for row in connection.execute("SELECT data FROM quizzes ORDER BY rowid")]
        quiz_classes = {
            row["quiz_id"]: row["class_id"]
            for row in connection.execute("SELECT quiz_id, class_id FROM quiz_classes WHERE class_id IS NOT NULL")
        }
        best_quiz_results = {
            row["quiz_id"]: json.loads(row["data"])
            for row in connection.execute("SELECT quiz_id, data FROM quiz_best_results")
        }
        quiz_drafts = [
            json.loads(row["data"])
            for row in connection.execute("SELECT data FROM quiz_drafts ORDER BY rowid")
        ]
        paused_quiz_runs = {
            row["quiz_id"]: json.loads(row["data"])
            for row in connection.execute("SELECT quiz_id, data FROM paused_quiz_runs")
        }
        metadata = {
            row["name"]: row["value"]
            for row in connection.execute(
                "SELECT name, value FROM app_metadata WHERE name IN ('theme', 'browser_storage_migrated', 'mobile_nav_side', 'dashboard_layout', 'pinned_notes', 'pinned_note_folders', 'revision')"
            )
        }
    return {
        "classes": classes,
        "assignments": assignments,
        "quizzes": quizzes,
        "quizClasses": quiz_classes,
        "bestQuizResults": best_quiz_results,
        "quizDrafts": quiz_drafts,
        "pausedQuizRuns": paused_quiz_runs,
        "theme": metadata.get("theme", "network"),
        "mobileNavSide": metadata.get("mobile_nav_side", "right"),
        "dashboardLayout": json.loads(
            metadata.get("dashboard_layout", json.dumps(DEFAULT_DASHBOARD_LAYOUT))
        ),
        "pinnedNotes": json.loads(metadata.get("pinned_notes", "[]")),
        "pinnedNoteFolders": json.loads(metadata.get("pinned_note_folders", "[]")),
        "browserStorageMigrated": metadata.get("browser_storage_migrated") == "1",
        "revision": int(metadata.get("revision", "1")),
    }


def validate_dashboard_layout(layout):
    if not isinstance(layout, dict):
        raise ValueError("dashboardLayout must be an object.")
    order = layout.get("order")
    hidden = layout.get("hidden")
    wide = layout.get("wide")
    if not isinstance(order, list) or not isinstance(hidden, list) or not isinstance(wide, list):
        raise ValueError("dashboardLayout arrays are invalid.")
    if len(order) != len(DASHBOARD_WIDGET_IDS) or set(order) != DASHBOARD_WIDGET_IDS:
        raise ValueError("dashboardLayout order is invalid.")
    if len(set(order)) != len(order):
        raise ValueError("dashboardLayout order contains duplicates.")
    for values in (hidden, wide):
        if len(set(values)) != len(values) or any(
            not isinstance(widget_id, str) or widget_id not in DASHBOARD_WIDGET_IDS
            for widget_id in values
        ):
            raise ValueError("dashboardLayout selections are invalid.")


def required_text(value, field, allow_empty=False):
    if not isinstance(value, str) or (not allow_empty and not value.strip()):
        raise ValueError(f"{field} must be a non-empty string.")
    return value


def remove_legacy_default_class(data):
    if not isinstance(data, dict):
        return
    classes = data.get("classes")
    if not isinstance(classes, list) or not any(
        isinstance(item, dict) and item.get("id") == LEGACY_DEFAULT_CLASS_ID
        for item in classes
    ):
        return
    data["classes"] = [
        item for item in classes
        if not isinstance(item, dict) or item.get("id") != LEGACY_DEFAULT_CLASS_ID
    ]
    assignments = data.get("assignments")
    if isinstance(assignments, list):
        data["assignments"] = [
            item for item in assignments
            if not isinstance(item, dict) or item.get("classId") != LEGACY_DEFAULT_CLASS_ID
        ]
    quiz_classes = data.get("quizClasses")
    if isinstance(quiz_classes, dict):
        data["quizClasses"] = {
            quiz_id: class_id
            for quiz_id, class_id in quiz_classes.items()
            if class_id != LEGACY_DEFAULT_CLASS_ID
        }


def validate_workspace(data):
    if not isinstance(data, dict):
        raise ValueError("Workspace data must be a JSON object.")
    for collection in ("classes", "assignments", "quizzes"):
        if not isinstance(data.get(collection), list):
            raise ValueError(f"{collection} must be an array.")

    classes = data["classes"]
    assignments = data["assignments"]
    quizzes = data["quizzes"]
    quiz_classes = data.get("quizClasses", {})
    if not isinstance(quiz_classes, dict):
        raise ValueError("quizClasses must be an object.")
    best_quiz_results = data.get("bestQuizResults", {})
    if not isinstance(best_quiz_results, dict):
        raise ValueError("bestQuizResults must be an object.")
    quiz_drafts = data.get("quizDrafts", [])
    paused_quiz_runs = data.get("pausedQuizRuns", {})
    theme = data.get("theme", "network")
    mobile_nav_side = data.get("mobileNavSide", "right")
    browser_storage_migrated = data.get("browserStorageMigrated", False)
    dashboard_layout = data.get("dashboardLayout", DEFAULT_DASHBOARD_LAYOUT)
    pinned_notes = data.get("pinnedNotes", [])
    pinned_note_folders = data.get("pinnedNoteFolders", [])
    if not isinstance(quiz_drafts, list):
        raise ValueError("quizDrafts must be an array.")
    if not isinstance(paused_quiz_runs, dict):
        raise ValueError("pausedQuizRuns must be an object.")
    if not isinstance(theme, str) or theme not in THEME_IDS:
        raise ValueError("The selected theme is not available.")
    if not isinstance(mobile_nav_side, str) or mobile_nav_side not in {"left", "right"}:
        raise ValueError("Mobile navigation position must be left or right.")
    if type(browser_storage_migrated) is not bool:
        raise ValueError("browserStorageMigrated must be true or false.")
    if not isinstance(dashboard_layout, dict):
        raise ValueError("dashboardLayout must be an object.")
    dashboard_order = dashboard_layout.get("order")
    dashboard_hidden = dashboard_layout.get("hidden")
    dashboard_wide = dashboard_layout.get("wide")
    if (
        not isinstance(dashboard_order, list)
        or any(not isinstance(widget_id, str) or widget_id not in DASHBOARD_WIDGET_IDS for widget_id in dashboard_order)
        or len(dashboard_order) != len(DASHBOARD_WIDGET_IDS)
        or set(dashboard_order) != DASHBOARD_WIDGET_IDS
    ):
        raise ValueError("Dashboard widget order must contain each available widget exactly once.")
    for field, values in (("hidden", dashboard_hidden), ("wide", dashboard_wide)):
        if (
            not isinstance(values, list)
            or any(not isinstance(widget_id, str) or widget_id not in DASHBOARD_WIDGET_IDS for widget_id in values)
            or len(values) != len(set(values))
        ):
            raise ValueError(f"Dashboard widget {field} settings are invalid.")
    if not isinstance(pinned_notes, list) or len(pinned_notes) > 20:
        raise ValueError("Pinned notes must be an array of at most 20 paths.")
    pinned_note_paths = set()
    for path in pinned_notes:
        if not isinstance(path, str) or len(path) > 500:
            raise ValueError("Pinned note paths must be strings of at most 500 characters.")
        if path in pinned_note_paths:
            raise ValueError("Pinned note paths must be unique.")
        try:
            note_path = notes_path(path)
        except ValueError as error:
            raise ValueError("Pinned notes must use valid paths inside the notes folder.") from error
        if note_path.suffix.lower() != ".md":
            raise ValueError("Only Markdown note files can be pinned.")
        pinned_note_paths.add(path)
    if not isinstance(pinned_note_folders, list) or len(pinned_note_folders) > 20:
        raise ValueError("Pinned note folders must be an array of at most 20 paths.")
    pinned_folder_paths = set()
    for path in pinned_note_folders:
        if not isinstance(path, str) or len(path) > 500:
            raise ValueError("Pinned note folder paths must be strings of at most 500 characters.")
        if path in pinned_folder_paths:
            raise ValueError("Pinned note folder paths must be unique.")
        try:
            folder_path = notes_path(path)
        except ValueError as error:
            raise ValueError("Pinned note folders must use valid paths inside the notes folder.") from error
        if folder_path.suffix.lower() == ".md":
            raise ValueError("Only folders can be pinned as note folders.")
        pinned_folder_paths.add(path)
    class_ids = set()
    class_names = set()
    class_folder_names = set()
    assignment_ids = set()
    quiz_ids = set()

    for item in classes:
        if not isinstance(item, dict):
            raise ValueError("Each class must be an object.")
        class_id = required_text(item.get("id"), "Class id")
        name = required_text(item.get("name"), "Class name")
        normalized_name = name.strip().lower()
        if normalized_name in class_names:
            raise ValueError("Class names must be unique, ignoring case.")
        class_names.add(normalized_name)
        notes_folder = item.get("notesFolder", class_notes_folder_name(name))
        if not isinstance(notes_folder, str) or class_notes_folder_name(notes_folder) != notes_folder:
            raise ValueError("Class notesFolder must be a normalized folder name.")
        normalized_folder_name = notes_folder.lower()
        if normalized_folder_name in class_folder_names:
            raise ValueError("Class names must map to unique notes folders.")
        class_folder_names.add(normalized_folder_name)
        archived = item.get("archived", False)
        if type(archived) is not bool:
            raise ValueError("Class archived must be true or false.")
        required_text(item.get("instructor", ""), "Instructor", allow_empty=True)
        required_text(item.get("details", ""), "Class details", allow_empty=True)
        color = item.get("color", "")
        if not isinstance(color, str) or (color and not re.fullmatch(r"#[0-9A-Fa-f]{6}", color)):
            raise ValueError("Class color must be a six-digit hex color.")
        if class_id in class_ids:
            raise ValueError("Class ids must be unique.")
        class_ids.add(class_id)

    for item in assignments:
        if not isinstance(item, dict):
            raise ValueError("Each assignment must be an object.")
        assignment_id = required_text(item.get("id"), "Assignment id")
        required_text(item.get("title"), "Assignment title")
        class_id = required_text(item.get("classId"), "Assignment classId")
        due_date = required_text(item.get("dueDate", ""), "Assignment dueDate", allow_empty=True)
        notes = required_text(item.get("notes", ""), "Assignment notes", allow_empty=True)
        link = required_text(item.get("link", ""), "Assignment link", allow_empty=True).strip()
        if len(notes) > 2000 or len(link) > 2048:
            raise ValueError("Assignment notes are limited to 2,000 characters and links to 2,048 characters.")
        if link:
            try:
                parsed_link = urlsplit(link)
                hostname = parsed_link.hostname
                parsed_link.port
            except ValueError as error:
                raise ValueError("Assignment links must be valid HTTP or HTTPS URLs.") from error
            if parsed_link.scheme.lower() not in ("http", "https") or not hostname:
                raise ValueError("Assignment links must be valid HTTP or HTTPS URLs.")
        if due_date:
            parse_iso_date(due_date, "Assignment dueDate")
        if class_id not in class_ids:
            raise ValueError("Each assignment must refer to an existing class.")
        if type(item.get("done")) is not bool:
            raise ValueError("Assignment done must be true or false.")
        if assignment_id in assignment_ids:
            raise ValueError("Assignment ids must be unique.")
        assignment_ids.add(assignment_id)

    for item in quizzes:
        if not isinstance(item, dict):
            raise ValueError("Each quiz must be an object.")
        quiz_id = required_text(item.get("id"), "Quiz id")
        required_text(item.get("title"), "Quiz title")
        required_text(item.get("description", ""), "Quiz description", allow_empty=True)
        required_text(item.get("category", ""), "Quiz category", allow_empty=True)
        if "source" in item:
            required_text(item.get("source", ""), "Quiz source", allow_empty=True)
        answer_key_note = required_text(
            item.get("answerKeyNote", ""), "Quiz AI footnote", allow_empty=True
        )
        if len(answer_key_note) > 2000:
            raise ValueError("Quiz AI footnotes are limited to 2,000 characters.")
        questions = item.get("questions")
        if not isinstance(questions, list) or not questions:
            raise ValueError("Each quiz must contain a non-empty questions array.")
        for question in questions:
            validate_quiz_question(question, allow_empty_text=False)
        if quiz_id in quiz_ids:
            raise ValueError("Quiz ids must be unique.")
        quiz_ids.add(quiz_id)
        json.dumps(item, ensure_ascii=False)

    for quiz_id, class_id in quiz_classes.items():
        required_text(quiz_id, "Quiz class assignment id")
        required_text(class_id, "Quiz class assignment classId")
        if class_id not in class_ids:
            raise ValueError("Each quiz class assignment must refer to an existing class.")

    for quiz_id, result in best_quiz_results.items():
        required_text(quiz_id, "Best result quiz id")
        if quiz_id not in quiz_ids:
            raise ValueError("Each best result must refer to an existing quiz.")
        if not isinstance(result, dict):
            raise ValueError("Each best quiz result must be an object.")
        for field in ("correct", "graded", "total", "waiting"):
            if type(result.get(field)) is not int or result[field] < 0:
                raise ValueError(f"Best quiz result {field} must be a non-negative integer.")
        if result["total"] != len(next(quiz for quiz in quizzes if quiz["id"] == quiz_id)["questions"]):
            raise ValueError("Best quiz result total must match its quiz question count.")
        if (
            result["correct"] > result["graded"]
            or result["graded"] > result["total"]
            or result["waiting"] + result["graded"] != result["total"]
        ):
            raise ValueError("Best quiz result scores are inconsistent.")
        required_text(result.get("completedAt"), "Best quiz result completion time")
        answers = result.get("answers")
        if not isinstance(answers, list) or len(answers) != result["total"]:
            raise ValueError("Best quiz result answers must match the quiz question count.")
        questions = next(quiz for quiz in quizzes if quiz["id"] == quiz_id)["questions"]
        for answer, question in zip(answers, questions):
            if not isinstance(answer, dict):
                raise ValueError("Each saved quiz answer must be an object.")
            validate_saved_quiz_answer(answer.get("value"), question, "Saved quiz answer")
            manual_correct = answer.get("manualCorrect")
            if manual_correct is not None and type(manual_correct) is not bool:
                raise ValueError("Saved manual review grade must be true, false, or null.")

    draft_ids = set()
    for draft in quiz_drafts:
        if not isinstance(draft, dict):
            raise ValueError("Each quiz draft must be an object.")
        draft_id = required_text(draft.get("id"), "Quiz draft id")
        required_text(draft.get("title", ""), "Quiz draft title", allow_empty=True)
        required_text(draft.get("description", ""), "Quiz draft description", allow_empty=True)
        answer_key_note = required_text(
            draft.get("answerKeyNote", ""), "Quiz draft AI footnote", allow_empty=True
        )
        if len(answer_key_note) > 2000:
            raise ValueError("Quiz draft AI footnotes are limited to 2,000 characters.")
        required_text(draft.get("savedAt", ""), "Quiz draft save time", allow_empty=True)
        questions = draft.get("questions")
        if not isinstance(questions, list):
            raise ValueError("Each quiz draft must contain a questions array.")
        if draft_id in draft_ids or draft_id in quiz_ids:
            raise ValueError("Quiz draft ids must be unique and separate from saved quiz ids.")
        draft_ids.add(draft_id)
        for question in questions:
            validate_quiz_question(question, allow_empty_text=True)
        json.dumps(draft, ensure_ascii=False)

    quizzes_by_id = {quiz["id"]: quiz for quiz in quizzes}
    for quiz_id, progress in paused_quiz_runs.items():
        required_text(quiz_id, "Paused quiz id")
        if quiz_id not in quizzes_by_id:
            raise ValueError("Each paused quiz run must refer to an existing quiz.")
        if not isinstance(progress, dict):
            raise ValueError("Each paused quiz run must be an object.")
        required_text(progress.get("fingerprint"), "Paused quiz fingerprint")
        required_text(progress.get("savedAt"), "Paused quiz save time")
        questions = quizzes_by_id[quiz_id]["questions"]
        if (
            type(progress.get("index")) is not int
            or progress["index"] < 0
            or progress["index"] >= len(questions)
        ):
            raise ValueError("Paused quiz question index is invalid.")
        answers = progress.get("answers")
        if not isinstance(answers, list) or len(answers) != len(questions):
            raise ValueError("Paused quiz answers must match the quiz question count.")
        for answer, question in zip(answers, questions):
            if not isinstance(answer, dict):
                raise ValueError("Each paused quiz answer must be an object.")
            validate_saved_quiz_answer(answer.get("value"), question, "Paused quiz answer")
            manual_correct = answer.get("manualCorrect")
            if manual_correct is not None and type(manual_correct) is not bool:
                raise ValueError("Paused manual review grade must be true, false, or null.")
        option_orders = progress.get("optionOrders")
        if option_orders is not None:
            if not isinstance(option_orders, list) or len(option_orders) != len(questions):
                raise ValueError("Paused quiz option orders must match the quiz question count.")
            for question, options in zip(questions, option_orders):
                if question["type"] not in {"multiple-choice", "multiple-select"}:
                    if options is not None:
                        raise ValueError("Only choice questions can have shuffled option orders.")
                    continue
                if (
                    not isinstance(options, list)
                    or not all(isinstance(option, str) for option in options)
                    or sorted(options) != sorted(question["options"])
                ):
                    raise ValueError("Paused quiz options must be a permutation of the original choices.")
        json.dumps(progress, ensure_ascii=False)


def validate_discord_webhook_url(value):
    if not isinstance(value, str) or len(value) > 500:
        raise ValueError("Enter a valid Discord webhook URL.")
    try:
        parsed = urlsplit(value.strip())
        port = parsed.port
    except ValueError as error:
        raise ValueError("Enter a valid Discord webhook URL.") from error
    if (
        parsed.scheme != "https"
        or parsed.hostname not in {"discord.com", "discordapp.com"}
        or port not in (None, 443)
        or parsed.username is not None
        or parsed.password is not None
        or parsed.query
        or parsed.fragment
        or not DISCORD_WEBHOOK_PATH.fullmatch(parsed.path)
    ):
        raise ValueError("Use a Discord HTTPS webhook URL from discord.com or discordapp.com.")
    return value.strip()


def validate_push_endpoint(value):
    if not isinstance(value, str) or len(value) > 2048:
        raise ValueError("The push subscription endpoint is invalid.")
    try:
        parsed = urlsplit(value)
        port = parsed.port
    except ValueError as error:
        raise ValueError("The push subscription endpoint is invalid.") from error
    if (
        parsed.scheme != "https"
        or parsed.hostname not in PUSH_ENDPOINT_HOSTS
        or port not in (None, 443)
        or parsed.username is not None
        or parsed.password is not None
        or not parsed.path
    ):
        raise ValueError("The push subscription endpoint is not a supported push service.")
    return value


def decode_subscription_key(value, field, expected_length):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", value):
        raise ValueError(f"The push subscription {field} key is invalid.")
    try:
        decoded = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except (ValueError, binascii.Error) as error:
        raise ValueError(f"The push subscription {field} key is invalid.") from error
    if len(decoded) != expected_length:
        raise ValueError(f"The push subscription {field} key is invalid.")
    return value


def validate_push_subscription(data):
    if not isinstance(data, dict):
        raise ValueError("Push subscription must be an object.")
    endpoint = validate_push_endpoint(data.get("endpoint"))
    keys = data.get("keys")
    if not isinstance(keys, dict):
        raise ValueError("Push subscription keys are missing.")
    return {
        "endpoint": endpoint,
        "keys": {
            "p256dh": decode_subscription_key(keys.get("p256dh"), "p256dh", 65),
            "auth": decode_subscription_key(keys.get("auth"), "auth", 16),
        },
    }


def validate_timezone(value):
    if not isinstance(value, str) or len(value) > 80:
        raise ValueError("Choose a valid time zone.")
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise ValueError("Choose a valid time zone.") from error
    return value


def validate_reminder_settings(reminders, reminder_time, time_zone):
    if (
        not isinstance(reminders, list)
        or any(not isinstance(item, str) or item not in REMINDER_TYPES for item in reminders)
        or len(reminders) != len(set(reminders))
    ):
        raise ValueError("Choose valid assignment reminder options.")
    if not isinstance(reminder_time, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", reminder_time):
        raise ValueError("Reminder time must use HH:MM in 24-hour time.")
    return reminders, reminder_time, validate_timezone(time_zone)


def validate_discord_events(events):
    if (
        not isinstance(events, list)
        or any(not isinstance(event, str) or event not in DISCORD_EVENTS for event in events)
        or len(events) != len(set(events))
    ):
        raise ValueError("Choose valid Discord notification events.")
    return events


def notification_settings_row(connection):
    row = connection.execute(
        "SELECT * FROM notification_settings WHERE id = 1"
    ).fetchone()
    if row is None:
        raise RuntimeError("Notification settings have not been initialized.")
    return row


def utc_now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def read_notification_settings():
    with closing(connect_database()) as connection:
        row = notification_settings_row(connection)
        subscription_count = connection.execute(
            "SELECT COUNT(*) FROM push_subscriptions"
        ).fetchone()[0]
    return {
        "reminders": json.loads(row["reminders_json"]),
        "reminderTime": row["reminder_time"],
        "timeZone": row["time_zone"],
        "discordConfigured": bool(row["discord_webhook_url"]),
        "discordEvents": json.loads(row["discord_events_json"]),
        "pushSubscriptionCount": subscription_count,
        "vapidPublicKey": VAPID_PUBLIC_KEY,
    }


def save_notification_settings(data):
    reminders, reminder_time, time_zone = validate_reminder_settings(
        data.get("reminders"), data.get("reminderTime"), data.get("timeZone")
    )
    discord_events = validate_discord_events(data.get("discordEvents"))
    webhook_url = data.get("discordWebhook", "")
    remove_webhook = data.get("removeDiscordWebhook", False)
    if not isinstance(webhook_url, str) or type(remove_webhook) is not bool:
        raise ValueError("Discord webhook settings are invalid.")
    if webhook_url.strip() and remove_webhook:
        raise ValueError("Enter a new webhook URL or remove the saved webhook, not both.")
    if webhook_url.strip():
        webhook_url = validate_discord_webhook_url(webhook_url)
    with closing(connect_database()) as connection:
        with connection:
            row = notification_settings_row(connection)
            saved_webhook = "" if remove_webhook else webhook_url or row["discord_webhook_url"]
            connection.execute(
                """
                UPDATE notification_settings
                SET reminders_json = ?, reminder_time = ?, time_zone = ?,
                    discord_webhook_url = ?, discord_events_json = ?
                WHERE id = 1
                """,
                (
                    json.dumps(reminders),
                    reminder_time,
                    time_zone,
                    saved_webhook,
                    json.dumps(discord_events),
                ),
            )


def save_push_subscription(data):
    subscription = validate_push_subscription(data.get("subscription"))
    time_zone = validate_timezone(data.get("timeZone"))
    now = utc_now()
    with closing(connect_database()) as connection:
        with connection:
            connection.execute(
                """
                INSERT INTO push_subscriptions (endpoint, subscription_json, created_at)
                VALUES (?, ?, ?)
                ON CONFLICT(endpoint) DO UPDATE SET
                    subscription_json = excluded.subscription_json,
                    created_at = excluded.created_at
                """,
                (subscription["endpoint"], json.dumps(subscription), now),
            )
            connection.execute(
                "UPDATE notification_settings SET time_zone = ? WHERE id = 1",
                (time_zone,),
            )


def remove_push_subscription(data):
    endpoint = validate_push_endpoint(data.get("endpoint"))
    with closing(connect_database()) as connection:
        with connection:
            connection.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint,))


class NotificationDeliveryError(Exception):
    def __init__(self, message, retryable=True, expired=False):
        super().__init__(message)
        self.retryable = retryable
        self.expired = expired


class RejectWebhookRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


def send_discord_message(webhook_url, content):
    webhook_url = validate_discord_webhook_url(webhook_url)
    request = Request(
        webhook_url,
        data=json.dumps(
            {"content": content[:1900], "allowed_mentions": {"parse": []}}
        ).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "Fieldnotes/1.0"},
        method="POST",
    )
    try:
        with build_opener(RejectWebhookRedirect).open(request, timeout=10) as response:
            if response.status not in (200, 204):
                raise NotificationDeliveryError(
                    f"Discord returned HTTP {response.status}.",
                    retryable=response.status == 429 or response.status >= 500,
                )
    except HTTPError as error:
        raise NotificationDeliveryError(
            f"Discord returned HTTP {error.code}.",
            retryable=error.code == 429 or error.code >= 500,
        ) from error
    except (URLError, TimeoutError, OSError) as error:
        raise NotificationDeliveryError("Discord could not be reached.") from error


def discord_message(payload):
    event = payload["event"]
    title = payload.get("title", "Assignment")
    course = payload.get("className", "Class")
    due_date = payload.get("dueDate", "")
    if event == "due_reminder":
        reminder_type = payload.get("reminderType")
        overdue_days = payload.get("daysOverdue", 1)
        overdue_unit = "day" if overdue_days == 1 else "days"
        heading = {
            "day_before": "Assignment reminder: due tomorrow",
            "due_date": "Assignment reminder: due today",
            "overdue_daily": f"Assignment reminder: {overdue_days} {overdue_unit} overdue",
        }.get(reminder_type, "Assignment due-date reminder")
    else:
        heading = {
            "assignment_created": "Assignment added",
            "assignment_updated": "Assignment updated",
            "assignment_completed": "Assignment completed",
        }.get(event, "Assignment update")
    details = [f"**{title}**", f"Class: {course}"]
    if due_date:
        try:
            due_date = dt.date.fromisoformat(due_date).strftime("%b %d, %Y").replace(" 0", " ")
        except ValueError:
            pass
        details.append(f"Due: {due_date}")
    return f"**{heading}**\n" + "\n".join(details)


def send_push_notification(subscription, payload):
    try:
        webpush(
            subscription_info=subscription,
            data=json.dumps(payload, ensure_ascii=False),
            vapid_private_key=str(VAPID_PRIVATE_KEY_PATH),
            vapid_claims={"sub": VAPID_SUBJECT},
            ttl=3600,
        )
    except WebPushException as error:
        response = getattr(error, "response", None)
        status = getattr(response, "status_code", None)
        if status in (404, 410):
            raise NotificationDeliveryError(
                "Push subscription expired.", retryable=False, expired=True
            ) from error
        raise NotificationDeliveryError(
            f"Push service returned HTTP {status}." if status else "Push delivery failed.",
            retryable=status is None or status == 429 or status >= 500,
        ) from error


def enqueue_outbox(connection, channel, target, event_key, payload):
    now = utc_now()
    connection.execute(
        """
        INSERT OR IGNORE INTO notification_outbox
            (channel, target, event_key, payload_json, created_at, next_attempt_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (channel, target, event_key, json.dumps(payload, ensure_ascii=False), now, now),
    )


def queue_assignment_change_events(connection, previous_assignments, new_assignments, class_names):
    settings = notification_settings_row(connection)
    if not settings["discord_webhook_url"]:
        return
    enabled_events = set(json.loads(settings["discord_events_json"]))
    previous_by_id = {item["id"]: item for item in previous_assignments}
    for assignment in new_assignments:
        previous = previous_by_id.get(assignment["id"])
        if previous is None:
            events = ["assignment_created"]
        else:
            events = []
            if (
                previous["title"] != assignment["title"]
                or previous["classId"] != assignment["classId"]
                or previous["dueDate"] != assignment.get("dueDate", "")
            ):
                events.append("assignment_updated")
            if not previous["done"] and assignment["done"]:
                events.append("assignment_completed")
        for event in events:
            if event not in enabled_events:
                continue
            payload = {
                "event": event,
                "title": assignment["title"],
                "className": class_names.get(assignment["classId"], "Class"),
                "dueDate": assignment.get("dueDate", ""),
            }
            enqueue_outbox(
                connection,
                "discord",
                "discord",
                f"assignment:{assignment['id']}:{event}:{uuid.uuid4().hex}",
                payload,
            )


def enqueue_due_reminders():
    with closing(connect_database()) as connection:
        settings = notification_settings_row(connection)
        reminders = set(json.loads(settings["reminders_json"]))
        discord_events = set(json.loads(settings["discord_events_json"]))
        discord_configured = bool(settings["discord_webhook_url"])
        subscriptions = [
            row["endpoint"]
            for row in connection.execute("SELECT endpoint FROM push_subscriptions")
        ]
        if not reminders or (
            not subscriptions and not (discord_configured and "due_reminder" in discord_events)
        ):
            return
        zone = ZoneInfo(settings["time_zone"])
        now = dt.datetime.now(dt.timezone.utc).astimezone(zone)
        if now.time().replace(second=0, microsecond=0) < dt.time.fromisoformat(settings["reminder_time"]):
            return
        assignments = connection.execute(
            """
            SELECT a.id, a.title, a.class_id, a.due_date, c.name AS class_name
            FROM assignments a
            JOIN classes c ON c.id = a.class_id
            WHERE a.done = 0 AND a.due_date != ''
            """
        ).fetchall()
        with connection:
            for assignment in assignments:
                due_date = dt.date.fromisoformat(assignment["due_date"])
                days_until_due = (due_date - now.date()).days
                if days_until_due == 1 and "day_before" in reminders:
                    reminder_type = "day_before"
                    body = f"{assignment['title']} is due tomorrow."
                elif days_until_due == 0 and "due_date" in reminders:
                    reminder_type = "due_date"
                    body = f"{assignment['title']} is due today."
                elif days_until_due < 0 and "overdue_daily" in reminders:
                    reminder_type = "overdue_daily"
                    overdue_days = abs(days_until_due)
                    unit = "day" if overdue_days == 1 else "days"
                    body = f"{assignment['title']} is {overdue_days} {unit} overdue."
                else:
                    continue
                event_key = (
                    f"reminder:{assignment['id']}:{assignment['due_date']}:"
                    f"{reminder_type}:{now.date().isoformat()}"
                )
                payload = {
                    "event": "due_reminder",
                    "reminderType": reminder_type,
                    "daysOverdue": max(1, abs(days_until_due)),
                    "title": assignment["title"],
                    "className": assignment["class_name"],
                    "dueDate": assignment["due_date"],
                    "body": body,
                    "tag": f"fieldnotes-assignment-{assignment['id']}",
                    "url": "/",
                }
                for endpoint in subscriptions:
                    enqueue_outbox(connection, "push", endpoint, event_key, payload)
                if discord_configured and "due_reminder" in discord_events:
                    enqueue_outbox(connection, "discord", "discord", event_key, payload)


def mark_outbox_item(row_id, status, error="", retry_after_seconds=0):
    next_attempt = (
        dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=retry_after_seconds)
    ).isoformat(timespec="seconds")
    with closing(connect_database()) as connection:
        with connection:
            connection.execute(
                """
                UPDATE notification_outbox
                SET status = ?, last_error = ?, attempts = attempts + 1,
                    next_attempt_at = ?
                WHERE id = ?
                """,
                (status, error[:250], next_attempt, row_id),
            )


def mark_outbox_sent(row_id):
    with closing(connect_database()) as connection:
        with connection:
            connection.execute(
                "UPDATE notification_outbox SET status = 'sent', last_error = '' WHERE id = ?",
                (row_id,),
            )


def deliver_outbox_item(row):
    payload = json.loads(row["payload_json"])
    if row["channel"] == "discord":
        with closing(connect_database()) as connection:
            webhook_url = notification_settings_row(connection)["discord_webhook_url"]
        if not webhook_url:
            mark_outbox_sent(row["id"])
            return
        send_discord_message(webhook_url, discord_message(payload))
        mark_outbox_sent(row["id"])
        return
    if row["channel"] == "push":
        with closing(connect_database()) as connection:
            subscription_row = connection.execute(
                "SELECT subscription_json FROM push_subscriptions WHERE endpoint = ?",
                (row["target"],),
            ).fetchone()
        if subscription_row is None:
            mark_outbox_sent(row["id"])
            return
        send_push_notification(json.loads(subscription_row["subscription_json"]), payload)
        mark_outbox_sent(row["id"])
        return
    raise NotificationDeliveryError("Unknown notification channel.", retryable=False)


def dispatch_outbox():
    with closing(connect_database()) as connection:
        rows = connection.execute(
            """
            SELECT id, channel, target, payload_json, attempts
            FROM notification_outbox
            WHERE status = 'pending' AND next_attempt_at <= ?
            ORDER BY id
            LIMIT 25
            """,
            (utc_now(),),
        ).fetchall()
    for row in rows:
        try:
            deliver_outbox_item(row)
        except NotificationDeliveryError as error:
            if error.expired and row["channel"] == "push":
                with closing(connect_database()) as connection:
                    with connection:
                        connection.execute(
                            "DELETE FROM push_subscriptions WHERE endpoint = ?",
                            (row["target"],),
                        )
                mark_outbox_sent(row["id"])
                logging.info("Removed an expired browser push subscription.")
            elif error.retryable and row["attempts"] < 7:
                retry_delay = min(3600, 30 * (2 ** row["attempts"]))
                mark_outbox_item(row["id"], "pending", str(error), retry_delay)
                logging.warning("Notification delivery will retry in %s seconds: %s", retry_delay, error)
            else:
                mark_outbox_item(row["id"], "failed", str(error))
                logging.error("Notification delivery failed permanently: %s", error)
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as error:
            mark_outbox_item(row["id"], "failed", "Invalid notification data.")
            logging.error("Invalid notification data in outbox item %s: %s", row["id"], error)


def notification_worker():
    while True:
        try:
            enqueue_due_reminders()
            dispatch_outbox()
        except (sqlite3.Error, OSError, ZoneInfoNotFoundError):
            logging.exception("The background notification worker encountered an error.")
        except Exception:
            logging.exception("The background notification worker encountered an unexpected error.")
        time.sleep(60)


def save_calendar_event(data, update=False):
    event = validate_calendar_event(data)
    if update and not event["id"]:
        raise ValueError("Event id is required when updating a calendar event.")
    event_id = event["id"] or uuid.uuid4().hex
    with closing(connect_database()) as connection:
        with connection:
            if connection.execute(
                "SELECT 1 FROM classes WHERE id = ?", (event["classId"],)
            ).fetchone() is None:
                raise ValueError("Choose a class that still exists.")
            if update:
                result = connection.execute(
                    """
                    UPDATE calendar_events
                    SET title = ?, class_id = ?, event_type = ?, start_date = ?,
                        start_time = ?, end_time = ?, recurrence = ?, recurrence_end_date = ?
                    WHERE id = ?
                    """,
                    (
                        event["title"],
                        event["classId"],
                        event["type"],
                        event["startDate"],
                        event["startTime"],
                        event["endTime"],
                        event["recurrence"],
                        event["recurrenceEndDate"],
                        event_id,
                    ),
                )
                if result.rowcount == 0:
                    raise FileNotFoundError("Calendar event not found.")
            else:
                connection.execute(
                    """
                    INSERT INTO calendar_events
                        (id, title, class_id, event_type, start_date, start_time,
                         end_time, recurrence, recurrence_end_date)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        event["title"],
                        event["classId"],
                        event["type"],
                        event["startDate"],
                        event["startTime"],
                        event["endTime"],
                        event["recurrence"],
                        event["recurrenceEndDate"],
                    ),
                )
    return event_id


def delete_calendar_event(event_id):
    required_text(event_id, "Event id")
    with closing(connect_database()) as connection:
        with connection:
            result = connection.execute("DELETE FROM calendar_events WHERE id = ?", (event_id,))
    return result.rowcount > 0


def quiz_answer_is_blank(answer):
    if answer is None:
        return True
    if isinstance(answer, str):
        return not answer.strip()
    if isinstance(answer, list):
        return not answer or all(isinstance(item, str) and not item.strip() for item in answer)
    return False


def validate_importable_quiz(quiz):
    if not isinstance(quiz, dict):
        raise ValueError("The quiz file must contain one JSON object.")
    exported_by = quiz.get("exportedBy")
    if exported_by is not None:
        required_text(exported_by, "Exported by", allow_empty=True)
    if "id" in quiz and quiz["id"] not in (None, ""):
        required_text(quiz["id"], "Quiz id")
    required_text(quiz.get("title"), "Quiz title")
    required_text(quiz.get("description", ""), "Quiz description", allow_empty=True)
    required_text(quiz.get("category", ""), "Quiz category", allow_empty=True)
    required_text(quiz.get("source", ""), "Quiz source", allow_empty=True)
    answer_key_note = required_text(quiz.get("answerKeyNote", ""), "Quiz AI footnote", allow_empty=True)
    if len(answer_key_note) > 2000:
        raise ValueError("Quiz AI footnotes are limited to 2,000 characters.")
    questions = quiz.get("questions")
    if not isinstance(questions, list) or not questions:
        raise ValueError("Each quiz must contain a non-empty questions array.")
    for index, question in enumerate(questions, start=1):
        if isinstance(question, dict) and quiz_answer_is_blank(question.get("answer")):
            question.pop("answer", None)
            question["manualReview"] = True
        validate_quiz_question(question, allow_empty_text=False)
        question_type = question.get("type")
        manual_review = question.get("manualReview") is True
        if question_type in {"multiple-choice", "multiple-select", "boolean"}:
            options = question.get("options", [])
            if len(options) < 2 or len(set(options)) != len(options):
                raise ValueError(f"Question {index} needs at least two unique options.")
        if question_type == "multiple-choice" and not manual_review:
            if question.get("answer") not in question.get("options", []):
                raise ValueError(f"Question {index} answer must match one of its options.")
        if question_type == "multiple-select" and not manual_review:
            answer = question.get("answer")
            if (
                not isinstance(answer, list)
                or not answer
                or len(set(answer)) != len(answer)
                or any(item not in question.get("options", []) for item in answer)
            ):
                raise ValueError(f"Question {index} answer must be a non-empty array of unique options.")
        if question_type == "boolean":
            if question.get("options") != ["True", "False"]:
                raise ValueError(f"Question {index} must use options ['True', 'False'].")
            if not manual_review and question.get("answer") not in {"True", "False"}:
                raise ValueError(f"Question {index} answer must be True or False.")
        if question_type == "short-answer" and not manual_review:
            answer = question.get("answer")
            if (
                not isinstance(answer, (str, list))
                or not answer
                or (isinstance(answer, str) and not answer.strip())
            ):
                raise ValueError(f"Question {index} needs at least one accepted answer.")


def remove_quiz_assets(quiz_ids):
    for quiz_id in quiz_ids:
        try:
            directory = quiz_assets_directory(quiz_id)
            if directory.exists():
                shutil.rmtree(directory)
        except OSError:
            logging.warning("Could not remove quiz assets for quiz %s.", quiz_id, exc_info=True)
        except ValueError:
            logging.warning("Could not resolve quiz asset path for quiz %s.", quiz_id, exc_info=True)


def save_imported_quiz(payload, file_name, class_id):
    extension = Path(file_name or "").suffix.lower()
    if extension == ".json":
        try:
            quiz = json.loads(payload.decode("utf-8"))
        except UnicodeDecodeError as error:
            raise ValueError("Quiz JSON must be UTF-8 encoded.") from error
        except json.JSONDecodeError as error:
            raise ValueError("That file is not valid JSON.") from error
        package_images = {}
    elif extension in {".quiz", ".zip"}:
        quiz, package_images = read_quiz_package_from_bytes(payload)
    else:
        raise ValueError("Import a .quiz package or a .json quiz file.")

    validate_importable_quiz(quiz)
    referenced_images = {
        normalize_quiz_image_reference(question["image"], "Question image")
        for question in quiz["questions"]
        if "image" in question
    }
    if referenced_images - set(package_images):
        missing = sorted(referenced_images - set(package_images))[0]
        raise ValueError(
            f"The quiz references images/{missing}, but that file is missing from the package."
        )

    with closing(connect_database()) as connection:
        if class_id:
            if connection.execute(
                "SELECT 1 FROM classes WHERE id = ?",
                (class_id,),
            ).fetchone() is None:
                raise ValueError("Choose a class that still exists.")
        candidate_id = quiz.get("id", "").strip() if isinstance(quiz.get("id"), str) else ""
        if not candidate_id:
            candidate_id = f"quiz-{uuid.uuid4().hex[:12]}"
        quiz_id = candidate_id
        while connection.execute("SELECT 1 FROM quizzes WHERE id = ?", (quiz_id,)).fetchone():
            quiz_id = f"{candidate_id}-{uuid.uuid4().hex[:6]}"
        quiz["id"] = quiz_id

    save_quiz_package_images(quiz["id"], package_images)
    try:
        with closing(connect_database()) as connection:
            with connection:
                connection.execute(
                    "INSERT INTO quizzes (id, data) VALUES (?, ?)",
                    (quiz["id"], json.dumps(quiz, ensure_ascii=False)),
                )
                connection.execute("DELETE FROM quiz_classes WHERE quiz_id = ?", (quiz["id"],))
                if class_id:
                    connection.execute(
                        "INSERT INTO quiz_classes (quiz_id, class_id) VALUES (?, ?)",
                        (quiz["id"], class_id),
                    )
                increment_workspace_revision(connection)
    except sqlite3.Error:
        remove_quiz_assets([quiz["id"]])
        raise
    return quiz


def convert_docx_to_pdf(payload):
    if not zipfile.is_zipfile(io.BytesIO(payload)):
        raise ValueError("That file is not a valid DOCX document.")
    try:
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            entries = archive.infolist()
            if (
                len(entries) > 10_000
                or sum(entry.file_size for entry in entries) > MAX_DOCX_UNCOMPRESSED_SIZE
            ):
                raise ValueError("The DOCX file is too large to convert.")
            required_parts = {"[Content_Types].xml", "_rels/.rels", "word/document.xml"}
            if not required_parts.issubset({entry.filename for entry in entries}):
                raise ValueError("That file is missing required DOCX content.")
    except zipfile.BadZipFile as error:
        raise ValueError("That file is not a valid DOCX document.") from error

    with tempfile.TemporaryDirectory(prefix="fieldnotes-docx-") as temporary_directory:
        temporary_path = Path(temporary_directory)
        input_path = temporary_path / "document.docx"
        output_path = temporary_path / "document.pdf"
        profile_path = temporary_path / "profile"
        input_path.write_bytes(payload)
        try:
            result = subprocess.run(
                [
                    "libreoffice",
                    "--headless",
                    "--nologo",
                    "--nodefault",
                    "--norestore",
                    f"-env:UserInstallation={profile_path.as_uri()}",
                    "--convert-to",
                    "pdf",
                    "--outdir",
                    str(temporary_path),
                    str(input_path),
                ],
                cwd=temporary_directory,
                capture_output=True,
                check=False,
                timeout=DOCX_CONVERSION_TIMEOUT,
            )
        except subprocess.TimeoutExpired as error:
            raise TimeoutError(
                "The conversion took too long. Try a smaller document."
            ) from error
        if result.returncode != 0 or not output_path.is_file():
            logging.warning(
                "LibreOffice could not convert a DOCX file (exit %s): %s",
                result.returncode,
                result.stderr.decode("utf-8", "replace")[-2000:],
            )
            raise RuntimeError(
                "LibreOffice could not convert this document. It may be damaged or use unsupported features."
            )
        if output_path.stat().st_size > MAX_CONVERTED_PDF_SIZE:
            raise ValueError("The converted PDF is too large to download.")
        pdf_data = output_path.read_bytes()
        if not pdf_data.startswith(b"%PDF-"):
            raise RuntimeError("The converter did not produce a valid PDF.")
        return pdf_data


def parse_image_pdf_upload(content_type, payload):
        if not content_type.lower().startswith("multipart/form-data;"):
            raise ValueError("Upload images using the image selection form.")
        if "\r" in content_type or "\n" in content_type:
            raise ValueError("The image upload is invalid.")
        try:
            headers = (
                f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n"
            ).encode("latin-1")
        except UnicodeEncodeError as error:
            raise ValueError("The image upload is invalid.") from error
        message = BytesParser(policy=email_policy.default).parsebytes(headers + payload)
        if not message.is_multipart():
            raise ValueError("The image upload is invalid.")

        images = []
        total_size = 0
        for part in message.iter_parts():
            if (
                part.get_content_disposition() != "form-data"
                or part.get_param("name", header="content-disposition") != "images"
                or not part.get_filename()
            ):
                continue
            image_data = part.get_payload(decode=True) or b""
            if not image_data or len(image_data) > MAX_IMAGE_PDF_FILE_SIZE:
                raise ValueError("Each image must be between 1 byte and 20 MB.")
            total_size += len(image_data)
            if total_size > MAX_IMAGE_PDF_TOTAL_SIZE:
                raise ValueError("The combined image upload must not exceed 100 MB.")
            images.append(image_data)
            if len(images) > MAX_IMAGE_PDF_FILES:
                raise ValueError("Choose no more than 20 images at a time.")
        if not images:
            raise ValueError("Choose at least one image to convert.")
        return images


def convert_images_to_pdf(image_payloads):
        try:
            from PIL import Image, ImageOps
        except ImportError as error:
            raise RuntimeError("Image conversion support is not installed.") from error

        supported_formats = {"BMP", "GIF", "JPEG", "PNG", "TIFF", "WEBP"}
        page_width, page_height = 1654, 2339
        margin = 80
        pages = []
        total_pixels = 0
        try:
            for image_payload in image_payloads:
                try:
                    with warnings.catch_warnings():
                        warnings.simplefilter("error", Image.DecompressionBombWarning)
                        with Image.open(io.BytesIO(image_payload)) as source:
                            if source.format not in supported_formats:
                                raise ValueError(
                                    "Use JPG, PNG, GIF, WebP, BMP, or TIFF images."
                                )
                            image_pixels = source.width * source.height
                            if (
                                image_pixels > MAX_IMAGE_PDF_IMAGE_PIXELS
                                or total_pixels + image_pixels > MAX_IMAGE_PDF_TOTAL_PIXELS
                            ):
                                raise ValueError(
                                    "The selected images have too many pixels to convert safely."
                                )
                            total_pixels += image_pixels
                            source.seek(0)
                            image = ImageOps.exif_transpose(source)
                            image.thumbnail(
                                (page_width - margin * 2, page_height - margin * 2),
                                Image.Resampling.LANCZOS,
                            )
                            page = Image.new("RGB", (page_width, page_height), "white")
                            position = (
                                (page_width - image.width) // 2,
                                (page_height - image.height) // 2,
                            )
                            if image.mode in ("RGBA", "LA") or "transparency" in image.info:
                                transparent_image = image.convert("RGBA")
                                page.paste(transparent_image, position, transparent_image)
                                transparent_image.close()
                            else:
                                page.paste(image.convert("RGB"), position)
                            image.close()
                            pages.append(page)
                except (
                    Image.DecompressionBombError,
                    Image.DecompressionBombWarning,
                    Image.UnidentifiedImageError,
                    OSError,
                ) as error:
                    raise ValueError(
                        "One of the selected files is not a supported or readable image."
                    ) from error

            output = io.BytesIO()
            pages[0].save(
                output,
                format="PDF",
                resolution=200.0,
                save_all=True,
                append_images=pages[1:],
                quality=90,
            )
            pdf_data = output.getvalue()
            if not pdf_data or len(pdf_data) > MAX_CONVERTED_PDF_SIZE:
                raise ValueError("The converted PDF is too large to download.")
            return pdf_data
        finally:
            for page in pages:
                page.close()


class FieldnotesHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def auth_token(self):
        cookie = SimpleCookie()
        cookie.load(self.headers.get("Cookie", ""))
        morsel = cookie.get("fieldnotes_session")
        return morsel.value if morsel else ""

    def authenticated(self):
        token = self.auth_token()
        if not token:
            return False
        token_hash = hashlib.sha256(token.encode("ascii", errors="ignore")).hexdigest()
        now = dt.datetime.now(dt.timezone.utc).isoformat()
        with closing(connect_database()) as connection:
            return connection.execute(
                "SELECT 1 FROM auth_sessions WHERE token_hash = ? AND expires_at > ?",
                (token_hash, now),
            ).fetchone() is not None

    def require_authentication(self):
        if self.authenticated():
            return True
        self.send_json(401, {"error": "Authentication required."})
        return False

    def set_auth_cookie(self, token):
        secure = self.headers.get("X-Forwarded-Proto", "").split(",", 1)[0].strip().lower() == "https"
        cookie = SimpleCookie()
        cookie["fieldnotes_session"] = token
        cookie["fieldnotes_session"]["httponly"] = True
        cookie["fieldnotes_session"]["samesite"] = "Lax"
        cookie["fieldnotes_session"]["path"] = "/"
        cookie["fieldnotes_session"]["max-age"] = str(AUTH_SESSION_DAYS * 24 * 60 * 60)
        if secure:
            cookie["fieldnotes_session"]["secure"] = True
        return cookie["fieldnotes_session"].OutputString()

    def clear_auth_cookie(self):
        cookie = SimpleCookie()
        cookie["fieldnotes_session"] = ""
        cookie["fieldnotes_session"]["httponly"] = True
        cookie["fieldnotes_session"]["samesite"] = "Lax"
        cookie["fieldnotes_session"]["path"] = "/"
        cookie["fieldnotes_session"]["max-age"] = "0"
        return cookie["fieldnotes_session"].OutputString()

    def log_message(self, format_string, *args):
        if "access_token=" not in self.requestline:
            super().log_message(format_string, *args)
            return
        safe_request_line = re.sub(
            r"([?&]access_token=)[^&\s]+",
            r"\1[redacted]",
            self.requestline,
        )
        logging.info(
            "%s - - [%s] %s",
            self.address_string(),
            self.log_date_time_string(),
            safe_request_line,
        )

    def send_json(self, status, data, headers=None):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def send_wopi_response(self, status, body=b"", headers=None):
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        if body:
            self.wfile.write(body)

    def wopi_document(self, file_id):
        if not collabora_configuration()["enabled"]:
            self.send_wopi_response(503)
            return None
        query = parse_qs(urlsplit(self.path).query)
        token = query.get("access_token", [""])[0]
        token_data = decode_valid_wopi_token(file_id, token)
        if token_data is None:
            self.send_wopi_response(401)
            return None
        try:
            relative_path = document_path_from_id(file_id)
            document = documents_path(relative_path)
        except ValueError:
            self.send_wopi_response(404)
            return None
        if not document.is_file() or document.suffix.lower() not in COLLABORA_DOCUMENT_EXTENSIONS:
            self.send_wopi_response(404)
            return None
        return document, token_data.get("readOnly", False), token_data.get("username", "")

    def handle_wopi_get(self, route_match):
        file_id, contents = route_match.groups()
        wopi_file = self.wopi_document(file_id)
        if wopi_file is None:
            return
        document, read_only, username = wopi_file
        try:
            if contents:
                body = document.read_bytes()
                self.send_wopi_response(
                    200,
                    body,
                    {"Content-Type": "application/octet-stream"},
                )
                return
            stat = document.stat()
            info = {
                "BaseFileName": document.name,
                "Size": stat.st_size,
                "OwnerId": username or "fieldnotes",
                "UserId": username or "fieldnotes-user",
                "UserFriendlyName": username or "Fieldnotes user",
                "UserCanWrite": not read_only,
                "UserCanRename": False,
                "UserCanNotWriteRelative": True,
                "SupportsUpdate": not read_only,
                "SupportsLocks": not read_only,
                "Version": f"{stat.st_mtime_ns}-{stat.st_size}",
            }
            body = json.dumps(info).encode("utf-8")
            self.send_wopi_response(
                200,
                body,
                {"Content-Type": "application/json; charset=utf-8"},
            )
        except OSError:
            logging.exception("Could not read a WOPI document.")
            self.send_wopi_response(500)

    def handle_wopi_post(self, route_match):
        file_id, contents = route_match.groups()
        wopi_file = self.wopi_document(file_id)
        if wopi_file is None:
            return
        document, read_only, _username = wopi_file
        operation = self.headers.get("X-WOPI-Override", "").upper()
        if read_only and operation != "GET_LOCK":
            self.send_wopi_response(403)
            return
        lock_id = self.headers.get("X-WOPI-Lock", "")
        if contents:
            if operation != "PUT":
                self.send_wopi_response(501)
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_wopi_response(400)
                return
            if content_length <= 0 or content_length > MAX_WOPI_FILE_SIZE:
                self.send_wopi_response(413)
                return
            payload = self.rfile.read(content_length)
            if len(payload) != content_length:
                self.send_wopi_response(400)
                return
            with WOPI_LOCK_GUARD:
                current = WOPI_LOCKS.get(file_id)
                if current and current[1] <= time.monotonic():
                    WOPI_LOCKS.pop(file_id, None)
                    current = None
                if current is None or current[0] != lock_id:
                    self.send_wopi_response(
                        409,
                        headers={"X-WOPI-Lock": current[0] if current else ""},
                    )
                    return
                WOPI_LOCKS[file_id] = (lock_id, time.monotonic() + MAX_WOPI_LOCK_AGE)
            try:
                temporary_path = document.with_name(f".{document.name}.{uuid.uuid4().hex}.tmp")
                try:
                    with temporary_path.open("xb") as document_file:
                        document_file.write(payload)
                        document_file.flush()
                        os.fsync(document_file.fileno())
                    temporary_path.replace(document)
                finally:
                    if temporary_path.exists():
                        temporary_path.unlink()
                stat = document.stat()
                self.send_wopi_response(
                    200,
                    headers={"X-WOPI-ItemVersion": f"{stat.st_mtime_ns}-{stat.st_size}"},
                )
            except OSError:
                logging.exception("Could not save a WOPI document.")
                self.send_wopi_response(500)
            return

        if operation not in {"LOCK", "REFRESH_LOCK", "UNLOCK", "GET_LOCK"}:
            self.send_wopi_response(501)
            return
        if operation != "GET_LOCK" and not lock_id:
            self.send_wopi_response(400)
            return
        with WOPI_LOCK_GUARD:
            current = WOPI_LOCKS.get(file_id)
            if current and current[1] <= time.monotonic():
                WOPI_LOCKS.pop(file_id, None)
                current = None
            response_headers = {"X-WOPI-Lock": current[0] if current else ""}
            if operation == "GET_LOCK":
                self.send_wopi_response(200, headers=response_headers)
                return
            if operation == "LOCK":
                if current is None:
                    WOPI_LOCKS[file_id] = (lock_id, time.monotonic() + MAX_WOPI_LOCK_AGE)
                    self.send_wopi_response(200)
                elif current[0] == lock_id:
                    WOPI_LOCKS[file_id] = (lock_id, time.monotonic() + MAX_WOPI_LOCK_AGE)
                    self.send_wopi_response(200)
                else:
                    self.send_wopi_response(409, headers=response_headers)
                return
            if current is None or current[0] != lock_id:
                self.send_wopi_response(409, headers=response_headers)
            elif operation == "UNLOCK":
                WOPI_LOCKS.pop(file_id, None)
                self.send_wopi_response(200)
            else:
                WOPI_LOCKS[file_id] = (lock_id, time.monotonic() + MAX_WOPI_LOCK_AGE)
                self.send_wopi_response(200)

    def read_json_body(self, maximum_size):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError as error:
            raise ValueError("Invalid Content-Length.") from error
        if content_length <= 0 or content_length > maximum_size:
            raise ValueError(f"Request must be between 1 byte and {maximum_size} bytes.")
        data = json.loads(self.rfile.read(content_length))
        if not isinstance(data, dict):
            raise ValueError("Request body must be a JSON object.")
        return data

    def send_document_file(self, document, disposition):
        body = document.read_bytes()
        filename = document.name
        ascii_filename = re.sub(r"[^A-Za-z0-9._-]+", "-", filename).strip("-._") or "document"
        self.send_response(200)
        self.send_header(
            "Content-Type",
            "application/pdf" if disposition == "inline" else "application/octet-stream",
        )
        self.send_header("Content-Length", str(len(body)))
        self.send_header(
            "Content-Disposition",
            f'{disposition}; filename="{ascii_filename}"; filename*=UTF-8\'\'{quote(filename)}',
        )
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def handle_documents_get(self, path):
        query = parse_qs(urlsplit(self.path).query)
        relative_path = query.get("path", [""])[0]
        try:
            if path == "/api/documents/folders":
                self.send_json(200, {"folders": list_document_folders()})
                return
            if path == "/api/documents":
                self.send_json(200, list_documents(relative_path))
                return
            document = documents_path(relative_path)
            if not document.is_file():
                self.send_json(404, {"error": "Document not found."})
                return
            if path == "/api/documents/metadata":
                extension = document.suffix.lower()
                stat = document.stat()
                self.send_json(
                    200,
                    {
                        "path": relative_path,
                        "modified": stat.st_mtime,
                        "size": stat.st_size,
                        "canEdit": extension in COLLABORA_DOCUMENT_EXTENSIONS,
                        "preview": "markdown" if extension == ".md" else "pdf" if extension == ".pdf" else "",
                    },
                )
                return
            if path == "/api/documents/markdown":
                if document.suffix.lower() != ".md":
                    self.send_json(400, {"error": "Markdown preview is only available for .md files."})
                    return
                if document.stat().st_size > MAX_NOTE_REQUEST_SIZE:
                    self.send_json(413, {"error": "Markdown preview is limited to 2 MB."})
                    return
                self.send_json(
                    200,
                    {"path": relative_path, "content": document.read_text(encoding="utf-8")},
                )
                return
            if path == "/api/documents/content":
                if document.suffix.lower() != ".pdf":
                    self.send_json(400, {"error": "Inline preview is only available for PDF files."})
                    return
                if document.stat().st_size > MAX_WOPI_FILE_SIZE:
                    self.send_json(413, {"error": "PDF preview is limited to 100 MB."})
                    return
                self.send_document_file(document, "inline")
                return
            if path == "/api/documents/download":
                self.send_document_file(document, "attachment")
                return
            if path == "/api/documents/editor":
                configuration = collabora_configuration()
                if not configuration["enabled"]:
                    self.send_json(503, {"error": configuration["message"]})
                    return
                launch_mode = query.get("mode", ["edit"])[0]
                if launch_mode not in {"edit", "view"}:
                    raise ValueError("Invalid Collabora launch mode.")
                extension = document.suffix.lower()
                if extension not in COLLABORA_DOCUMENT_EXTENSIONS:
                    self.send_json(400, {"error": "Collabora does not support this file type."})
                    return
                action_url = collabora_action(extension, launch_mode)
                file_id = document_id(relative_path)
                account = auth_account()
                username = account["username"] if account is not None else ""
                token, expires = create_wopi_token(
                    file_id,
                    read_only=launch_mode == "view",
                    username=username,
                )
                wopi_src = f"{WOPI_BASE_URL}/wopi/files/{file_id}"
                self.send_json(
                    200,
                    {
                        "actionUrl": action_url,
                        "wopiSrc": wopi_src,
                        "accessToken": token,
                        "accessTokenTtl": expires * 1000,
                    },
                )
                return
            self.send_error(404)
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except FileNotFoundError:
            self.send_json(404, {"error": "Document not found."})
        except (OSError, UnicodeDecodeError):
            logging.exception("Could not read a stored document.")
            self.send_json(500, {"error": "Could not read the selected document."})
        except (HTTPError, URLError, ElementTree.ParseError):
            logging.exception("Could not get the Collabora editor configuration.")
            self.send_json(502, {"error": "Could not connect to Collabora discovery."})

    def do_GET(self):
        path = urlsplit(self.path).path
        wopi_route = WOPI_ROUTE.fullmatch(path)
        if wopi_route:
            self.handle_wopi_get(wopi_route)
            return
        if path == "/api/auth/session":
            account = auth_account()
            self.send_json(
                200,
                {
                    "configured": account is not None,
                    "authenticated": self.authenticated() if account is not None else False,
                    "username": account["username"] if account is not None and self.authenticated() else "",
                },
            )
            return
        if path == "/api/auth/account":
            if not self.require_authentication():
                return
            account = auth_account()
            self.send_json(
                200,
                {"username": account["username"] if account is not None else ""},
            )
            return
        public_image_paths = {"/api/notes/images", "/api/quizzes/images"}
        if (
            path.startswith("/api/")
            and path not in public_image_paths
            and not path.startswith("/api/auth/")
            and not self.require_authentication()
        ):
            return
        if path in {
            "/api/documents",
            "/api/documents/folders",
            "/api/documents/metadata",
            "/api/documents/markdown",
            "/api/documents/content",
            "/api/documents/download",
            "/api/documents/editor",
        }:
            self.handle_documents_get(path)
            return
        if path == "/api/server-status":
            try:
                disk = shutil.disk_usage(DATABASE_PATH.parent)
                self.send_json(
                    200,
                    {
                        "uptimeSeconds": max(0, int(time.monotonic() - SERVER_STARTED_AT)),
                        "version": APP_VERSION,
                        "diskTotalBytes": disk.total,
                        "diskUsedBytes": disk.used,
                        "diskFreeBytes": disk.free,
                        "databaseBytes": DATABASE_PATH.stat().st_size,
                    },
                )
            except OSError:
                logging.exception("Could not read server status.")
                self.send_json(500, {"error": "Could not read server status."})
            return
        if path == "/api/quizzes/images":
            query = parse_qs(urlsplit(self.path).query)
            quiz_id = query.get("quizId", [""])[0]
            image_name = query.get("name", [""])[0]
            try:
                body, suffix = read_quiz_image_bytes(quiz_id, image_name)
                mime_type = mimetypes.types_map.get(suffix, "application/octet-stream")
                self.send_response(200)
                self.send_header("Content-Type", mime_type)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(body)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError:
                self.send_json(404, {"error": "Quiz image not found."})
            except OSError:
                logging.exception("Could not read a quiz image.")
                self.send_json(500, {"error": "Could not read the quiz image."})
            return
        if path == "/api/quizzes/export":
            query = parse_qs(urlsplit(self.path).query)
            quiz_id = query.get("id", [""])[0]
            try:
                required_text(quiz_id, "Quiz id")
                with closing(connect_database()) as connection:
                    row = connection.execute(
                        "SELECT data FROM quizzes WHERE id = ?",
                        (quiz_id,),
                    ).fetchone()
                if row is None:
                    self.send_json(404, {"error": "Quiz not found."})
                    return
                quiz = json.loads(row["data"])
                account = auth_account()
                username = account["username"] if account is not None else ""
                if not isinstance(quiz.get("exportedBy"), str) or not quiz["exportedBy"].strip():
                    quiz["exportedBy"] = username or "Unknown user"
                    with closing(connect_database()) as connection:
                        with connection:
                            connection.execute(
                                "UPDATE quizzes SET data = ? WHERE id = ?",
                                (json.dumps(quiz, ensure_ascii=False), quiz_id),
                            )
                            increment_workspace_revision(connection)
                package = build_quiz_package(quiz)
                raw_name = str(quiz.get("id", "fieldnotes-quiz"))
                safe_name = re.sub(r'[^A-Za-z0-9._-]+', "-", raw_name).strip("-._") or "fieldnotes-quiz"
                filename = f"{safe_name}.quiz"
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Length", str(len(package)))
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(package)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not read a quiz for export.")
                self.send_json(500, {"error": "Could not export that quiz."})
            except OSError:
                logging.exception("Could not build a quiz package.")
                self.send_json(500, {"error": "Could not export that quiz."})
            return
        if path == "/api/notes":
            try:
                self.send_json(200, list_notes())
            except OSError:
                logging.exception("Could not list Markdown notes.")
                self.send_json(500, {"error": "Could not list Markdown notes."})
            return
        if path == "/api/notes/images":
            query = parse_qs(urlsplit(self.path).query)
            relative_path = query.get("path", [""])[0]
            image_name = query.get("name", [""])[0]
            try:
                if not NOTE_IMAGE_NAME.fullmatch(image_name):
                    raise ValueError("Invalid note image name.")
                image = note_image_directory(relative_path) / image_name
                if image.is_symlink():
                    raise ValueError("Symbolic links are not supported in the notes folder.")
                body = image.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", NOTE_IMAGE_EXTENSIONS[image.suffix])
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(body)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except OSError:
                logging.exception("Could not read a note image.")
                self.send_json(500, {"error": "Could not read the note image."})
            return
        if path == "/api/notes/search":
            query = parse_qs(urlsplit(self.path).query)
            search_term = query.get("q", [""])[0].strip()
            folder = query.get("folder", [""])[0]
            try:
                self.send_json(200, search_notes(search_term, folder))
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except (OSError, UnicodeDecodeError):
                logging.exception("Could not search Markdown notes.")
                self.send_json(500, {"error": "Could not search Markdown notes."})
            return
        if path == "/api/documents/search":
            query = parse_qs(urlsplit(self.path).query)
            search_term = query.get("q", [""])[0].strip()
            try:
                self.send_json(200, search_documents(search_term))
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not search stored documents.")
                self.send_json(500, {"error": "Could not search stored documents."})
            return
        if path == "/api/notes/file":
            query = parse_qs(urlsplit(self.path).query)
            relative_path = query.get("path", [""])[0]
            try:
                note = notes_path(relative_path)
                if note.suffix.lower() != ".md" or not note.is_file():
                    self.send_json(404, {"error": "Markdown note not found."})
                    return
                content = normalize_note_image_markup(note.read_text(encoding="utf-8"))
                self.send_json(200, {"path": relative_path, "content": content})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except (OSError, UnicodeDecodeError):
                logging.exception("Could not read Markdown note.")
                self.send_json(500, {"error": "Could not read Markdown note."})
            return
        if path == "/api/state":
            try:
                self.send_json(200, read_workspace())
            except sqlite3.Error:
                logging.exception("Could not read the SQLite workspace.")
                self.send_json(500, {"error": "Could not read the workspace database."})
            return
        if path == "/api/settings/collabora":
            self.send_json(200, public_collabora_settings())
            return
        if path == "/api/calendar/events":
            query = parse_qs(urlsplit(self.path).query)
            try:
                events = list_calendar_events(
                    query.get("start", [""])[0],
                    query.get("end", [""])[0],
                )
                self.send_json(200, {"events": events})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not read calendar events.")
                self.send_json(500, {"error": "Could not read calendar events."})
            return
        if path == "/AI.md":
            try:
                body = AI_INSTRUCTIONS_PATH.read_bytes()
            except OSError:
                logging.exception("Could not read the quiz AI instructions.")
                self.send_json(404, {"error": "Quiz AI instructions are unavailable."})
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/markdown; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if parse_qs(urlsplit(self.path).query).get("download") == ["1"]:
                version = APP_VERSION if APP_VERSION.lower().startswith("v") else f"v{APP_VERSION}"
                filename = f"AI-{version}.md"
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/health":
            body = b"ok\n"
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == "/api/settings/preferences":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(4096)
                theme = data.get("theme")
                mobile_nav_side = data.get("mobileNavSide")
                dashboard_layout = data.get("dashboardLayout")
                metadata_updates = []
                if theme is not None:
                    if not isinstance(theme, str) or theme not in THEME_IDS:
                        raise ValueError("The selected theme is not available.")
                    metadata_updates.append(("theme", theme))
                if mobile_nav_side is not None:
                    if mobile_nav_side not in ("left", "right"):
                        raise ValueError("The mobile navigation side must be left or right.")
                    metadata_updates.append(("mobile_nav_side", mobile_nav_side))
                if dashboard_layout is not None:
                    if not isinstance(dashboard_layout, dict):
                        raise ValueError("dashboardLayout must be an object.")
                    validate_dashboard_layout(dashboard_layout)
                    metadata_updates.append(("dashboard_layout", json.dumps(dashboard_layout, ensure_ascii=False)))
                if not metadata_updates:
                    raise ValueError("No preference was provided.")
                with closing(connect_database()) as connection:
                    with connection:
                        connection.executemany(
                            "INSERT INTO app_metadata (name, value) VALUES (?, ?) "
                            "ON CONFLICT(name) DO UPDATE SET value = excluded.value",
                            metadata_updates,
                        )
                        revision = increment_workspace_revision(connection)
                self.send_json(200, {"ok": True, "revision": revision})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not save workspace preferences.")
                self.send_json(500, {"error": "Could not save workspace preferences."})
            return
        if path == "/api/quizzes/progress":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(MAX_REQUEST_SIZE)
                quiz_id = data.get("quizId")
                progress = data.get("progress")
                if not isinstance(quiz_id, str) or not quiz_id.strip():
                    raise ValueError("Quiz id must be a non-empty string.")
                if progress is not None and not isinstance(progress, dict):
                    raise ValueError("Quiz progress must be an object or null.")
                with closing(connect_database()) as connection:
                    with connection:
                        if progress is None:
                            connection.execute(
                                "DELETE FROM paused_quiz_runs WHERE quiz_id = ?",
                                (quiz_id,),
                            )
                        else:
                            connection.execute(
                                "INSERT INTO paused_quiz_runs (quiz_id, data) "
                                "VALUES (?, ?) "
                                "ON CONFLICT(quiz_id) DO UPDATE SET data = excluded.data",
                                (quiz_id, json.dumps(progress, ensure_ascii=False)),
                            )
                        revision = increment_workspace_revision(connection)
                self.send_json(200, {"ok": True, "revision": revision})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not save quiz progress.")
                self.send_json(500, {"error": "Could not save quiz progress."})
            return
        if path == "/api/quizzes/result":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(MAX_REQUEST_SIZE)
                quiz_id = data.get("quizId")
                result = data.get("result")
                if not isinstance(quiz_id, str) or not quiz_id.strip():
                    raise ValueError("Quiz id must be a non-empty string.")
                if not isinstance(result, dict):
                    raise ValueError("Quiz result must be an object.")
                with closing(connect_database()) as connection:
                    with connection:
                        connection.execute(
                            "INSERT INTO quiz_best_results (quiz_id, data) "
                            "VALUES (?, ?) "
                            "ON CONFLICT(quiz_id) DO UPDATE SET data = excluded.data",
                            (quiz_id, json.dumps(result, ensure_ascii=False)),
                        )
                        revision = increment_workspace_revision(connection)
                self.send_json(200, {"ok": True, "revision": revision})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not save quiz result.")
                self.send_json(500, {"error": "Could not save quiz result."})
            return
        if path == "/api/notes/pinned":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(4096)
                kind = data.get("kind")
                item_path = data.get("path")
                pinned = data.get("pinned")
                if kind not in ("note", "folder"):
                    raise ValueError("Pinned item kind must be note or folder.")
                if not isinstance(item_path, str) or not item_path.strip():
                    raise ValueError("Pinned item path must be a non-empty string.")
                if type(pinned) is not bool:
                    raise ValueError("Pinned must be true or false.")
                metadata_name = "pinned_notes" if kind == "note" else "pinned_note_folders"
                limit = MAX_PINNED_NOTES if kind == "note" else MAX_PINNED_NOTE_FOLDERS
                with closing(connect_database()) as connection:
                    with connection:
                        row = connection.execute(
                            "SELECT value FROM app_metadata WHERE name = ?",
                            (metadata_name,),
                        ).fetchone()
                        try:
                            items = json.loads(row["value"]) if row else []
                        except (json.JSONDecodeError, TypeError):
                            items = []
                        if not isinstance(items, list):
                            items = []
                        items = [item for item in items if isinstance(item, str)]
                        if pinned and item_path not in items:
                            if len(items) >= limit:
                                self.send_json(409, {"error": f"You can pin up to {limit} {kind}s."})
                                return
                            items.append(item_path)
                        elif not pinned:
                            items = [item for item in items if item != item_path]
                        connection.execute(
                            "INSERT INTO app_metadata (name, value) VALUES (?, ?) "
                            "ON CONFLICT(name) DO UPDATE SET value = excluded.value",
                            (metadata_name, json.dumps(items, ensure_ascii=False)),
                        )
                        revision = increment_workspace_revision(connection)
                self.send_json(200, {"pinned": pinned, "path": item_path, "revision": revision})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not update pinned notes.")
                self.send_json(500, {"error": "Could not update pinned items."})
            return
        if path == "/api/auth/account/username":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(4096)
                username = validate_auth_username(data.get("username", ""))
                current_password = data.get("currentPassword", "")
                if not isinstance(current_password, str):
                    raise ValueError("Current password must be a string.")
                account = auth_account()
                if account is None:
                    raise ValueError("Authentication has not been configured.")
                if not verify_password(current_password, account["password_hash"]):
                    self.send_json(401, {"error": "Current password is incorrect."})
                    return
                with closing(connect_database()) as connection:
                    with connection:
                        connection.execute(
                            "UPDATE auth_accounts SET username = ? WHERE id = 1",
                            (username,),
                        )
                self.send_json(200, {"username": username})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not update the account username.")
                self.send_json(500, {"error": "Could not update the account username."})
            return
        if path == "/api/auth/account/password":
            if not self.require_authentication():
                return
            try:
                data = self.read_json_body(4096)
                current_password = data.get("currentPassword", "")
                new_password = data.get("newPassword", "")
                confirm_password = data.get("confirmPassword", "")
                if not all(isinstance(value, str) for value in (
                    current_password,
                    new_password,
                    confirm_password,
                )):
                    raise ValueError("Password fields must be strings.")
                if new_password != confirm_password:
                    raise ValueError("New passwords do not match.")
                if len(new_password) < 8:
                    raise ValueError("Password must be at least 8 characters.")
                if len(new_password) > 128:
                    raise ValueError("Password must be 128 characters or fewer.")
                if not AUTH_PASSWORD_PATTERN.fullmatch(new_password):
                    raise ValueError(
                        "Password must include at least one letter, one number, "
                        "and one special character."
                    )
                account = auth_account()
                if account is None:
                    raise ValueError("Authentication has not been configured.")
                if not verify_password(current_password, account["password_hash"]):
                    self.send_json(401, {"error": "Current password is incorrect."})
                    return
                with closing(connect_database()) as connection:
                    with connection:
                        connection.execute(
                            "UPDATE auth_accounts SET password_hash = ? WHERE id = 1",
                            (hash_password(new_password),),
                        )
                        current_token = self.auth_token()
                        if current_token:
                            current_hash = hashlib.sha256(current_token.encode("ascii")).hexdigest()
                            connection.execute(
                                "DELETE FROM auth_sessions WHERE token_hash != ?",
                                (current_hash,),
                            )
                self.send_json(200, {"updated": True})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not update the account password.")
                self.send_json(500, {"error": "Could not update the account password."})
            return
        if path == "/api/auth/setup":
            try:
                data = self.read_json_body(4096)
                username = validate_auth_username(data.get("username", ""))
                password = data.get("password", "")
                confirm_password = data.get("confirmPassword", "")
                if not isinstance(password, str) or not isinstance(confirm_password, str):
                    raise ValueError("Password must be a string.")
                if password != confirm_password:
                    raise ValueError("Passwords do not match.")
                if len(password) < 8:
                    raise ValueError("Password must be at least 8 characters.")
                if len(password) > 128:
                    raise ValueError("Password must be 128 characters or fewer.")
                if not AUTH_PASSWORD_PATTERN.fullmatch(password):
                    raise ValueError(
                        "Password must include at least one letter, one number, "
                        "and one special character."
                    )
                with closing(connect_database()) as connection:
                    account = connection.execute(
                        "SELECT 1 FROM auth_accounts WHERE id = 1"
                    ).fetchone()
                    if account is not None:
                        raise ValueError("Authentication has already been configured.")
                    with connection:
                        connection.execute(
                            """
                            INSERT INTO auth_accounts (id, username, password_hash, created_at)
                            VALUES (1, ?, ?, ?)
                            """,
                            (
                                username,
                                hash_password(password),
                                dt.datetime.now(dt.timezone.utc).isoformat(),
                            ),
                        )
                token = create_auth_session()
                self.send_json(
                    200,
                    {"configured": True, "authenticated": True, "username": username},
                    {"Set-Cookie": self.set_auth_cookie(token)},
                )
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not configure authentication.")
                self.send_json(500, {"error": "Could not configure authentication."})
            return
        if path == "/api/auth/login":
            try:
                data = self.read_json_body(4096)
                username = validate_auth_username(data.get("username", ""))
                password = data.get("password", "")
                if not isinstance(password, str):
                    raise ValueError("Password must be a string.")
                account = auth_account()
                if account is None:
                    raise ValueError("Authentication has not been configured.")
                account_username = account["username"].strip().lower()
                if account_username != username or not verify_password(password, account["password_hash"]):
                    self.send_json(401, {"error": "Incorrect username or password."})
                    return
                token = create_auth_session()
                self.send_json(
                    200,
                    {
                        "configured": True,
                        "authenticated": True,
                        "username": account["username"],
                    },
                    {"Set-Cookie": self.set_auth_cookie(token)},
                )
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not log in.")
                self.send_json(500, {"error": "Could not log in."})
            return
        if path == "/api/auth/logout":
            destroy_auth_session(self.auth_token())
            self.send_json(
                200,
                {"configured": auth_account() is not None, "authenticated": False},
                {"Set-Cookie": self.clear_auth_cookie()},
            )
            return
        if path.startswith("/api/") and not self.require_authentication():
            return
        wopi_route = WOPI_ROUTE.fullmatch(path)
        if wopi_route:
            self.handle_wopi_post(wopi_route)
            return
        if path == "/api/classes/archive":
            try:
                data = self.read_json_body(4096)
                state = set_class_archived(data.get("classId"), data.get("archived"))
                self.send_json(200, state)
            except FileExistsError as error:
                self.send_json(409, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not update class archive status.")
                self.send_json(500, {"error": "Could not update the class archive status."})
            except OSError:
                logging.exception("Could not move class notes.")
                self.send_json(500, {"error": "Could not move the class notes folder."})
            return
        if path == "/api/settings/collabora/test":
            try:
                if self.read_json_body(1024):
                    raise ValueError("Connection test requests must have an empty JSON object.")
                self.send_json(200, test_collabora_connection())
            except ValueError as error:
                self.send_json(
                    400,
                    {
                        "error": str(error),
                        "browserUrl": COLLABORA_URL,
                        "wopiBaseUrl": WOPI_BASE_URL,
                    },
                )
            except HTTPError as error:
                logging.warning("Collabora discovery test returned HTTP %s.", error.code)
                self.send_json(
                    502,
                    {
                        "error": f"Collabora discovery returned HTTP {error.code}.",
                        "browserUrl": COLLABORA_URL,
                        "wopiBaseUrl": WOPI_BASE_URL,
                    },
                )
            except (URLError, ElementTree.ParseError, OSError):
                logging.exception("Could not test the Collabora connection.")
                self.send_json(
                    502,
                    {
                        "error": "Could not connect to or read Collabora discovery.",
                        "browserUrl": COLLABORA_URL,
                        "wopiBaseUrl": WOPI_BASE_URL,
                    },
                )
            return
        if path == "/api/settings/collabora":
            try:
                settings = save_collabora_settings(
                    self.read_json_body(MAX_REQUEST_SIZE)
                )
                self.send_json(200, settings)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not save Collabora settings.")
                self.send_json(500, {"error": "Could not save Collabora settings."})
            return
        if path == "/api/documents/move":
            try:
                data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
                moved_path = move_document(data.get("source"), data.get("folder"))
                self.send_json(200, {"path": moved_path})
            except FileExistsError as error:
                self.send_json(409, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not move a stored document.")
                self.send_json(500, {"error": "Could not move the document."})
            return
        if path == "/api/documents/create":
            try:
                data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
                if not isinstance(data, dict):
                    raise ValueError("Invalid document details.")
                name = data.get("name")
                if not isinstance(name, str):
                    raise ValueError("Enter a document name.")
                name = name.strip()
                document_format = data.get("format", "docx")
                if (
                    not isinstance(document_format, str)
                    or document_format not in {"docx", "xlsx", "pptx"}
                ):
                    raise ValueError("Choose a supported Collabora document type.")
                for extension in ("docx", "xlsx", "pptx"):
                    if name.lower().endswith(f".{extension}"):
                        name = name[:-(len(extension) + 1)]
                        break
                if (
                    not name
                    or len(name) > 100
                    or name in (".", "..")
                    or "/" in name
                    or "\\" in name
                    or "\0" in name
                    or any(ord(char) < 32 for char in name)
                ):
                    raise ValueError("Enter a valid document name without slashes.")
                relative_folder = data.get("folder", "")
                folder = documents_path(relative_folder, allow_root=True)
                if not folder.is_dir():
                    self.send_json(404, {"error": "The selected document folder does not exist."})
                    return
                relative_path = (
                    f"{relative_folder}/{name}.{document_format}"
                    if relative_folder
                    else f"{name}.{document_format}"
                )
                target = documents_path(relative_path)
                content = create_blank_collabora_document(document_format)
                target_created = False
                try:
                    with target.open("xb") as output:
                        target_created = True
                        output.write(content)
                except OSError:
                    if target_created:
                        try:
                            target.unlink()
                        except OSError:
                            logging.exception("Could not remove a partial blank document.")
                    raise
                self.send_json(201, {"path": relative_path})
            except FileExistsError:
                self.send_json(409, {"error": "A file or folder with that name already exists."})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not create a blank document.")
                self.send_json(500, {"error": "Could not create the document."})
            return
        if path == "/api/documents/folders":
            try:
                data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
                relative_path = data.get("path")
                folder = documents_path(relative_path)
                if not folder.parent.is_dir():
                    self.send_json(404, {"error": "The parent document folder does not exist."})
                    return
                folder.mkdir()
                self.send_json(201, {"path": relative_path})
            except FileExistsError:
                self.send_json(409, {"error": "A file or folder with that name already exists."})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not create a document folder.")
                self.send_json(500, {"error": "Could not create the document folder."})
            return
        if path == "/api/documents/upload":
            query = parse_qs(urlsplit(self.path).query)
            relative_folder = query.get("path", [""])[0]
            try:
                try:
                    file_name = unquote_to_bytes(
                        self.headers.get("X-Fieldnotes-File-Name", "")
                    ).decode("utf-8")
                except UnicodeDecodeError as error:
                    raise ValueError("The selected filename is invalid.") from error
                if (
                    not file_name
                    or file_name in (".", "..")
                    or "/" in file_name
                    or "\\" in file_name
                    or "\0" in file_name
                    or any(ord(char) < 32 for char in file_name)
                ):
                    raise ValueError("The selected filename is invalid.")
                folder = documents_path(relative_folder, allow_root=True)
                if not folder.is_dir():
                    self.send_json(404, {"error": "The selected document folder does not exist."})
                    return
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_DOCUMENT_UPLOAD_SIZE:
                    self.send_json(413, {"error": "Document uploads must be between 1 byte and 100 MB."})
                    return
                payload = self.rfile.read(content_length)
                if len(payload) != content_length:
                    raise ValueError("The uploaded document was incomplete.")
                target = documents_path(
                    f"{relative_folder}/{file_name}" if relative_folder else file_name
                )
                with target.open("xb") as document_file:
                    document_file.write(payload)
                self.send_json(201, {"path": target.relative_to(DOCUMENTS_ROOT).as_posix()})
            except FileExistsError:
                self.send_json(409, {"error": "A file or folder with that name already exists."})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not save an uploaded document.")
                self.send_json(500, {"error": "Could not save the selected document."})
            return
        if path == "/api/convert/docx-to-pdf":
            try:
                try:
                    file_name = unquote_to_bytes(
                        self.headers.get("X-Fieldnotes-File-Name", "")
                    ).decode("utf-8")
                except UnicodeDecodeError as error:
                    raise ValueError("The selected filename is invalid.") from error
                if (
                    not file_name.lower().endswith(".docx")
                    or "/" in file_name
                    or "\\" in file_name
                ):
                    raise ValueError("Select a .docx Word document to convert.")
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_DOCX_CONVERSION_SIZE:
                    self.send_json(
                        413,
                        {"error": "DOCX files must be between 1 byte and 25 MB."},
                    )
                    return
                payload = self.rfile.read(content_length)
                if len(payload) != content_length:
                    raise ValueError("The uploaded DOCX file was incomplete.")
                pdf_data = convert_docx_to_pdf(payload)
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Length", str(len(pdf_data)))
                self.send_header(
                    "Content-Disposition", 'attachment; filename="converted.pdf"'
                )
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(pdf_data)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except TimeoutError as error:
                logging.warning("DOCX conversion timed out.")
                self.send_json(504, {"error": str(error)})
            except RuntimeError as error:
                self.send_json(422, {"error": str(error)})
            except OSError:
                logging.exception("Could not run the DOCX converter.")
                self.send_json(500, {"error": "The DOCX converter could not process this file."})
            return
        if path == "/api/convert/images-to-pdf":
            try:
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_IMAGE_PDF_REQUEST_SIZE:
                    self.send_json(
                        413,
                        {"error": "The combined image upload must not exceed 100 MB."},
                    )
                    return
                payload = self.rfile.read(content_length)
                if len(payload) != content_length:
                    raise ValueError("The image upload was incomplete.")
                images = parse_image_pdf_upload(
                    self.headers.get("Content-Type", ""), payload
                )
                pdf_data = convert_images_to_pdf(images)
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Length", str(len(pdf_data)))
                self.send_header(
                    "Content-Disposition", 'attachment; filename="images-to-pdf.pdf"'
                )
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(pdf_data)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except RuntimeError as error:
                logging.exception("Image to PDF conversion is unavailable.")
                self.send_json(500, {"error": str(error)})
            except OSError:
                logging.exception("Could not run the image to PDF converter.")
                self.send_json(500, {"error": "The selected images could not be converted."})
            return
        if path == "/api/quizzes/images":
            query = parse_qs(urlsplit(self.path).query)
            quiz_id = query.get("quizId", [""])[0]
            try:
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_NOTE_IMAGE_SIZE:
                    raise ValueError(
                        f"Images must be between 1 byte and {MAX_NOTE_IMAGE_SIZE} bytes."
                    )
                image_data = self.rfile.read(content_length)
                if len(image_data) != content_length:
                    raise ValueError("The uploaded image was incomplete.")
                content_type = self.headers.get("Content-Type", "").partition(";")[0].strip().lower()
                image_name = store_quiz_image(quiz_id, image_data, content_type)
                self.send_json(201, {"image": image_name})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not save a quiz image.")
                self.send_json(500, {"error": "Could not save the quiz image."})
            return
        if path == "/api/quizzes/import":
            query = parse_qs(urlsplit(self.path).query)
            class_id = query.get("classId", [""])[0]
            file_name = self.headers.get("X-Fieldnotes-File-Name", "")
            try:
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_QUIZ_PACKAGE_SIZE:
                    raise ValueError(
                        f"Quiz imports must be between 1 byte and {MAX_QUIZ_PACKAGE_SIZE} bytes."
                    )
                payload = self.rfile.read(content_length)
                if len(payload) != content_length:
                    raise ValueError("The uploaded quiz file was incomplete.")
                quiz = save_imported_quiz(payload, file_name, class_id)
                self.send_json(201, {"quiz": quiz})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not import a quiz package.")
                self.send_json(500, {"error": "Could not import that quiz."})
            except OSError:
                logging.exception("Could not save an imported quiz package.")
                self.send_json(500, {"error": "Could not import that quiz."})
            return
        if path == "/api/notes/images":
            query = parse_qs(urlsplit(self.path).query)
            relative_path = query.get("path", [""])[0]
            try:
                note = notes_path(relative_path)
                if note.suffix.lower() != ".md" or not note.is_file():
                    self.send_json(404, {"error": "Markdown note not found."})
                    return
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError as error:
                    raise ValueError("Invalid Content-Length.") from error
                if content_length <= 0 or content_length > MAX_NOTE_IMAGE_SIZE:
                    raise ValueError(f"Images must be between 1 byte and {MAX_NOTE_IMAGE_SIZE} bytes.")
                image_data = self.rfile.read(content_length)
                if len(image_data) != content_length:
                    raise ValueError("The uploaded image was incomplete.")
                content_type = self.headers.get("Content-Type", "").partition(";")[0].strip().lower()
                image_type = NOTE_IMAGE_TYPES.get(content_type)
                if not image_type or not valid_note_image(content_type, image_data):
                    raise ValueError("Paste a PNG, JPEG, GIF, or WebP image.")
                image_directory = note_image_directory(relative_path)
                image_directory.mkdir(parents=True, exist_ok=True)
                if image_directory.is_symlink() or not image_directory.resolve().is_relative_to(NOTES_ROOT):
                    raise ValueError("Invalid notes path.")
                extension, _ = image_type
                image_name = f"{uuid.uuid4().hex}{extension}"
                with (image_directory / image_name).open("xb") as image_file:
                    image_file.write(image_data)
                source = f"/api/notes/images?{urlencode({'path': relative_path, 'name': image_name})}"
                self.send_json(201, {"src": source})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except OSError:
                logging.exception("Could not save a note image.")
                self.send_json(500, {"error": "Could not save the note image."})
            return
        if path == "/api/calendar/events":
            try:
                event_id = save_calendar_event(
                    self.read_json_body(MAX_CALENDAR_REQUEST_SIZE)
                )
                self.send_json(201, {"id": event_id})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not create calendar event.")
                self.send_json(500, {"error": "Could not create calendar event."})
            return
        if path == "/api/notes/move":
            try:
                data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
                destination_path, content = move_note(data.get("source"), data.get("folder"))
                self.send_json(200, {"path": destination_path, "content": content})
            except FileExistsError as error:
                self.send_json(409, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except OSError:
                logging.exception("Could not move a Markdown note.")
                self.send_json(500, {"error": "Could not move the Markdown note."})
            return
        if path not in ("/api/notes/folders", "/api/notes/files"):
            self.send_error(404)
            return
        try:
            data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
            relative_path = data.get("path")
            target = notes_path(relative_path)
            if path == "/api/notes/folders":
                target.mkdir()
                self.send_json(201, {"path": relative_path})
                return
            if target.suffix.lower() != ".md":
                raise ValueError("Note filenames must end in .md.")
            content = data.get("content", "")
            if not isinstance(content, str):
                raise ValueError("Note content must be a string.")
            content = normalize_note_image_markup(content)
            if not target.parent.is_dir():
                self.send_json(404, {"error": "The selected notes folder does not exist."})
                return
            with target.open("x", encoding="utf-8", newline="\n") as note_file:
                note_file.write(content)
            self.send_json(201, {"path": relative_path})
        except FileExistsError:
            self.send_json(409, {"error": "A folder or note with that name already exists."})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except OSError:
            logging.exception("Could not create a Markdown note or folder.")
            self.send_json(500, {"error": "Could not create the Markdown note or folder."})

    def do_DELETE(self):
        path = urlsplit(self.path)
        if path.path.startswith("/api/") and not self.require_authentication():
            return
        if path.path in ("/api/documents/file", "/api/documents/folder"):
            relative_path = parse_qs(path.query).get("path", [""])[0]
            try:
                target = documents_path(relative_path)
                if path.path == "/api/documents/file":
                    if not target.is_file():
                        self.send_json(404, {"error": "Document not found."})
                        return
                    target.unlink()
                else:
                    if not target.is_dir():
                        self.send_json(404, {"error": "Document folder not found."})
                        return
                    shutil.rmtree(target)
                self.send_json(200, {"ok": True, "revision": revision})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError:
                self.send_json(404, {"error": "The selected document or folder was not found."})
            except OSError:
                logging.exception("Could not delete a stored document.")
                self.send_json(500, {"error": "Could not delete the selected document."})
            return
        if path.path == "/api/calendar/events":
            query = parse_qs(path.query)
            event_id = query.get("id", [""])[0]
            try:
                if not delete_calendar_event(event_id):
                    self.send_json(404, {"error": "Calendar event not found."})
                    return
                self.send_json(200, {"ok": True})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not delete calendar event.")
                self.send_json(500, {"error": "Could not delete calendar event."})
            return
        if path.path in ("/api/notes/file", "/api/notes/folder"):
            relative_path = parse_qs(path.query).get("path", [""])[0]
            try:
                if path.path == "/api/notes/folder" and relative_path.casefold() == "archived":
                    self.send_json(400, {"error": "The Archived folder is protected and cannot be deleted."})
                    return
                target = notes_path(relative_path)
                if path.path == "/api/notes/file":
                    if target.suffix.lower() != ".md" or not target.is_file():
                        self.send_json(404, {"error": "Markdown note not found."})
                        return
                    image_directory = note_image_directory(relative_path)
                    if image_directory.exists():
                        shutil.rmtree(image_directory)
                    target.unlink()
                else:
                    if not target.is_dir():
                        self.send_json(404, {"error": "Notes folder not found."})
                        return
                    shutil.rmtree(target)
                self.send_json(200, {"ok": True})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError:
                self.send_json(404, {"error": "The selected note or folder was not found."})
            except OSError:
                logging.exception("Could not delete a Markdown note or folder.")
                self.send_json(500, {"error": "Could not delete the Markdown note or folder."})
            return
        self.send_error(404)

    def do_PUT(self):
        path = urlsplit(self.path).path
        if path.startswith("/api/") and not self.require_authentication():
            return
        if path == "/api/calendar/events":
            try:
                event_id = save_calendar_event(
                    self.read_json_body(MAX_CALENDAR_REQUEST_SIZE),
                    update=True,
                )
                self.send_json(200, {"id": event_id})
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            except FileNotFoundError as error:
                self.send_json(404, {"error": str(error)})
            except sqlite3.Error:
                logging.exception("Could not update calendar event.")
                self.send_json(500, {"error": "Could not update calendar event."})
            return
        if path != "/api/notes/file":
            return self._handle_workspace_put()
        query = parse_qs(urlsplit(self.path).query)
        relative_path = query.get("path", [""])[0]
        try:
            data = self.read_json_body(MAX_NOTE_REQUEST_SIZE)
            content = data.get("content")
            if not isinstance(content, str):
                raise ValueError("Note content must be a string.")
            note = notes_path(relative_path)
            if note.suffix.lower() != ".md" or not note.is_file():
                self.send_json(404, {"error": "Markdown note not found."})
                return
            content = normalize_note_image_markup(content)
            note.write_text(content, encoding="utf-8", newline="\n")
            self.send_json(200, {"path": relative_path})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except OSError:
            logging.exception("Could not save Markdown note.")
            self.send_json(500, {"error": "Could not save Markdown note."})

    def _handle_workspace_put(self):
        if urlsplit(self.path).path != "/api/state":
            self.send_error(404)
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(400, {"error": "Invalid Content-Length."})
            return
        if content_length <= 0 or content_length > MAX_REQUEST_SIZE:
            self.send_json(413, {"error": "Workspace request must be between 1 byte and 5 MB."})
            return

        try:
            data = json.loads(self.rfile.read(content_length))
            remove_legacy_default_class(data)
            validate_workspace(data)
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as error:
            self.send_json(400, {"error": str(error)})
            return

        with closing(connect_database()) as connection:
            current_revision = get_workspace_revision(connection)
            incoming_revision = data.get("revision")
            if incoming_revision is not None:
                if not isinstance(incoming_revision, int) or isinstance(incoming_revision, bool):
                    self.send_json(400, {"error": "Invalid workspace revision."})
                    return
                if incoming_revision != current_revision:
                    self.send_json(409, {
                        "error": "The workspace changed in another tab or device. Refresh and try again.",
                        "revision": current_revision,
                    })
                    return

        connection = connect_database()
        created_note_folders = []
        moved_deleted_class_folders = []
        created_archive_root = False
        database_saved = False

        def cleanup_created_note_folders():
            if database_saved:
                return
            for folder in reversed(created_note_folders):
                try:
                    folder.rmdir()
                except OSError:
                    logging.warning(
                        "Could not remove a newly created class notes folder after workspace save failed.",
                        exc_info=True,
                    )

        def rollback_deleted_class_note_moves():
            if database_saved:
                return
            for moved_folder, source_parent, source_name in reversed(moved_deleted_class_folders):
                try:
                    move_notes_folder(moved_folder, source_parent, source_name)
                except OSError:
                    logging.exception("Could not restore a deleted class notes folder after workspace save failed.")
            if created_archive_root:
                try:
                    notes_path("Archived").rmdir()
                except OSError:
                    logging.warning("Could not remove the empty archive folder after workspace save failed.", exc_info=True)

        try:
            removed_quiz_ids = set()
            with connection:
                existing_classes = {
                    row["id"]: row
                    for row in connection.execute(
                        "SELECT id, name, notes_folder, archived FROM classes"
                    )
                }
                existing_class_ids = set(existing_classes)
                existing_quiz_ids = {
                    row["id"] for row in connection.execute("SELECT id FROM quizzes")
                }
                incoming_class_ids = {item["id"] for item in data["classes"]}
                incoming_quiz_ids = {item["id"] for item in data["quizzes"]}
                removed_quiz_ids = existing_quiz_ids - incoming_quiz_ids
                removed_classes = [
                    existing_classes[class_id]
                    for class_id in existing_class_ids - incoming_class_ids
                ]
                if removed_classes:
                    archive_root = notes_path("Archived")
                    if not archive_root.exists():
                        archive_root.mkdir()
                        created_archive_root = True
                    elif not archive_root.is_dir():
                        raise FileExistsError("A note file named Archived already exists.")

                    note_folder_moves = []
                    for removed_class in removed_classes:
                        archive_name = class_notes_folder_name(removed_class["name"])
                        source_folder = (
                            f"Archived/{archive_name}"
                            if removed_class["archived"]
                            else removed_class["notes_folder"] or archive_name
                        )
                        if source_folder == "Archived":
                            continue
                        destination_folder = f"Archived/{archive_name}"
                        if source_folder == destination_folder:
                            continue
                        source = notes_path(source_folder)
                        if not source.exists():
                            continue
                        if not source.is_dir():
                            raise FileExistsError("A class notes path is not a folder.")
                        moved_folder = move_notes_folder(source_folder, "Archived", archive_name)
                        moved_deleted_class_folders.append(
                            (moved_folder, source_folder.rpartition("/")[0], source_folder.rsplit("/", 1)[-1])
                        )
                        note_folder_moves.append((source_folder, moved_folder))

                    def move_pinned_path(note_path):
                        for old_prefix, new_prefix in note_folder_moves:
                            if note_path == old_prefix:
                                return new_prefix
                            if note_path.startswith(f"{old_prefix}/"):
                                return f"{new_prefix}{note_path[len(old_prefix):]}"
                        return note_path

                    data["pinnedNotes"] = [
                        move_pinned_path(note_path)
                        for note_path in data.get("pinnedNotes", [])
                    ]
                    pinned_folders = [
                        move_pinned_path(folder)
                        for folder in data.get("pinnedNoteFolders", [])
                    ]
                    data["pinnedNoteFolders"] = pinned_folders

                for item in data["classes"]:
                    if item["id"] in existing_class_ids:
                        continue
                    folder = notes_path(class_notes_folder_name(item["name"]))
                    try:
                        folder.mkdir()
                    except FileExistsError:
                        if folder.is_dir():
                            continue
                        raise
                    created_note_folders.append(folder)
                connection.execute("DELETE FROM assignments")
                connection.execute("DELETE FROM quizzes")
                connection.execute("DELETE FROM quiz_classes")
                connection.execute("DELETE FROM quiz_best_results")
                for class_id in existing_class_ids - incoming_class_ids:
                    connection.execute("DELETE FROM classes WHERE id = ?", (class_id,))
                connection.executemany(
                    """
                    INSERT INTO classes (id, name, instructor, details, color, archived, notes_folder)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        instructor = excluded.instructor,
                        details = excluded.details,
                        color = excluded.color,
                        archived = excluded.archived,
                        notes_folder = excluded.notes_folder
                    """,
                    [
                        (
                            item["id"],
                            item["name"],
                            item.get("instructor", ""),
                            item.get("details", ""),
                            item.get("color", ""),
                            int(item.get("archived", False)),
                            item.get("notesFolder") or class_notes_folder_name(item["name"]),
                        )
                        for item in data["classes"]
                    ],
                )
                connection.executemany(
                    "INSERT INTO quiz_classes (quiz_id, class_id) VALUES (?, ?)",
                    list(data.get("quizClasses", {}).items()),
                )
                connection.executemany(
                    "INSERT INTO assignments (id, title, class_id, due_date, done, notes, link) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [
                        (
                            item["id"],
                            item["title"],
                            item["classId"],
                            item.get("dueDate", ""),
                            int(item["done"]),
                            item.get("notes", ""),
                            item.get("link", "").strip(),
                        )
                        for item in data["assignments"]
                    ],
                )
                connection.executemany(
                    "INSERT INTO quizzes (id, data) VALUES (?, ?)",
                    [(item["id"], json.dumps(item, ensure_ascii=False)) for item in data["quizzes"]],
                )
                connection.executemany(
                    "INSERT INTO quiz_best_results (quiz_id, data) VALUES (?, ?)",
                    [
                        (quiz_id, json.dumps(result, ensure_ascii=False))
                        for quiz_id, result in data.get("bestQuizResults", {}).items()
                    ],
                )
                connection.execute("DELETE FROM quiz_drafts")
                connection.executemany(
                    "INSERT INTO quiz_drafts (id, data) VALUES (?, ?)",
                    [
                        (draft["id"], json.dumps(draft, ensure_ascii=False))
                        for draft in data.get("quizDrafts", [])
                    ],
                )
                connection.execute("DELETE FROM paused_quiz_runs")
                connection.executemany(
                    "INSERT INTO paused_quiz_runs (quiz_id, data) VALUES (?, ?)",
                    [
                        (quiz_id, json.dumps(progress, ensure_ascii=False))
                        for quiz_id, progress in data.get("pausedQuizRuns", {}).items()
                    ],
                )
                connection.executemany(
                    """
                    INSERT INTO app_metadata (name, value) VALUES (?, ?)
                    ON CONFLICT(name) DO UPDATE SET value = excluded.value
                    """,
                    [
                        ("theme", data.get("theme", "network")),
                        (
                            "browser_storage_migrated",
                            "1" if data.get("browserStorageMigrated", False) else "0",
                        ),
                        ("mobile_nav_side", data.get("mobileNavSide", "right")),
                        (
                            "dashboard_layout",
                            json.dumps(
                                data.get("dashboardLayout", DEFAULT_DASHBOARD_LAYOUT),
                                ensure_ascii=False,
                            ),
                        ),
                        (
                            "pinned_notes",
                            json.dumps(data.get("pinnedNotes", []), ensure_ascii=False),
                        ),
                        (
                            "pinned_note_folders",
                            json.dumps(data.get("pinnedNoteFolders", []), ensure_ascii=False),
                        ),
                    ],
                )
                revision = increment_workspace_revision(connection)
            database_saved = True
            if removed_quiz_ids:
                remove_quiz_assets(removed_quiz_ids)
        except FileExistsError:
            rollback_deleted_class_note_moves()
            cleanup_created_note_folders()
            self.send_json(409, {"error": "A notes folder already exists at the archive destination or a new class notes folder."})
            return
        except ValueError as error:
            rollback_deleted_class_note_moves()
            cleanup_created_note_folders()
            self.send_json(409, {"error": str(error)})
            return
        except OSError:
            rollback_deleted_class_note_moves()
            cleanup_created_note_folders()
            logging.exception("Could not archive deleted class notes or create a notes folder for a new class.")
            self.send_json(500, {"error": "Could not move class notes into Archived or create a notes folder for a new class."})
            return
        except sqlite3.Error:
            rollback_deleted_class_note_moves()
            cleanup_created_note_folders()
            logging.exception("Could not save the SQLite workspace.")
            self.send_json(500, {"error": "Could not save the workspace database."})
            return
        finally:
            connection.close()

        self.send_json(200, {"ok": True})


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    initialize_database()
    server = ThreadingHTTPServer(("0.0.0.0", 8000), FieldnotesHandler)
    logging.info("Fieldnotes server listening on port 8000.")
    server.serve_forever()
