import json
import logging
import os
import sqlite3
from contextlib import closing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


WEB_ROOT = Path(__file__).resolve().parent.parent / "frontend"
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", "/data/fieldnotes.sqlite3"))
NOTES_ROOT = Path(os.environ.get("NOTES_PATH", "/notes")).resolve()
MAX_REQUEST_SIZE = 5 * 1024 * 1024
MAX_NOTE_REQUEST_SIZE = 2 * 1024 * 1024
MAX_SEARCH_QUERY_LENGTH = 200


def notes_path(relative_path, allow_root=False):
    if not isinstance(relative_path, str) or "\\" in relative_path or "\0" in relative_path:
        raise ValueError("Invalid notes path.")
    if not relative_path and allow_root:
        return NOTES_ROOT
    parts = relative_path.split("/")
    if not relative_path or any(part in ("", ".", "..") for part in parts):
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


def list_notes():
    folders = []
    files = []
    for current, directory_names, file_names in os.walk(NOTES_ROOT, followlinks=False):
        current_path = Path(current)
        directory_names[:] = sorted(
            name for name in directory_names if not (current_path / name).is_symlink()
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
            name for name in directory_names if not (current_path / name).is_symlink()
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


def connect_database():
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    NOTES_ROOT.mkdir(parents=True, exist_ok=True)
    with closing(connect_database()) as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS classes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                instructor TEXT NOT NULL DEFAULT '',
                details TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS assignments (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                due_date TEXT NOT NULL DEFAULT '',
                done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
            );
            CREATE TABLE IF NOT EXISTS quizzes (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quiz_classes (
                quiz_id TEXT PRIMARY KEY,
                class_id TEXT REFERENCES classes(id) ON DELETE SET NULL
            );
            """
        )


def read_workspace():
    with closing(connect_database()) as connection:
        classes = [
            {"id": row["id"], "name": row["name"], "instructor": row["instructor"], "details": row["details"]}
            for row in connection.execute("SELECT id, name, instructor, details FROM classes ORDER BY rowid")
        ]
        assignments = [
            {
                "id": row["id"],
                "title": row["title"],
                "classId": row["class_id"],
                "dueDate": row["due_date"],
                "done": bool(row["done"]),
            }
            for row in connection.execute(
                "SELECT id, title, class_id, due_date, done FROM assignments ORDER BY rowid"
            )
        ]
        quizzes = [json.loads(row["data"]) for row in connection.execute("SELECT data FROM quizzes ORDER BY rowid")]
        quiz_classes = {
            row["quiz_id"]: row["class_id"]
            for row in connection.execute("SELECT quiz_id, class_id FROM quiz_classes WHERE class_id IS NOT NULL")
        }
    return {"classes": classes, "assignments": assignments, "quizzes": quizzes, "quizClasses": quiz_classes}


def required_text(value, field, allow_empty=False):
    if not isinstance(value, str) or (not allow_empty and not value.strip()):
        raise ValueError(f"{field} must be a non-empty string.")
    return value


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
    class_ids = set()
    assignment_ids = set()
    quiz_ids = set()

    for item in classes:
        if not isinstance(item, dict):
            raise ValueError("Each class must be an object.")
        class_id = required_text(item.get("id"), "Class id")
        required_text(item.get("name"), "Class name")
        required_text(item.get("instructor", ""), "Instructor", allow_empty=True)
        required_text(item.get("details", ""), "Class details", allow_empty=True)
        if class_id in class_ids:
            raise ValueError("Class ids must be unique.")
        class_ids.add(class_id)

    for item in assignments:
        if not isinstance(item, dict):
            raise ValueError("Each assignment must be an object.")
        assignment_id = required_text(item.get("id"), "Assignment id")
        required_text(item.get("title"), "Assignment title")
        class_id = required_text(item.get("classId"), "Assignment classId")
        required_text(item.get("dueDate", ""), "Assignment dueDate", allow_empty=True)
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
        if not isinstance(item.get("questions"), list) or not item["questions"]:
            raise ValueError("Each quiz must contain a non-empty questions array.")
        if quiz_id in quiz_ids:
            raise ValueError("Quiz ids must be unique.")
        quiz_ids.add(quiz_id)
        json.dumps(item, ensure_ascii=False)

    for quiz_id, class_id in quiz_classes.items():
        required_text(quiz_id, "Quiz class assignment id")
        required_text(class_id, "Quiz class assignment classId")
        if class_id not in class_ids:
            raise ValueError("Each quiz class assignment must refer to an existing class.")


class FieldnotesHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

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

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/notes":
            try:
                self.send_json(200, list_notes())
            except OSError:
                logging.exception("Could not list Markdown notes.")
                self.send_json(500, {"error": "Could not list Markdown notes."})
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
        if path == "/api/notes/file":
            query = parse_qs(urlsplit(self.path).query)
            relative_path = query.get("path", [""])[0]
            try:
                note = notes_path(relative_path)
                if note.suffix.lower() != ".md" or not note.is_file():
                    self.send_json(404, {"error": "Markdown note not found."})
                    return
                self.send_json(200, {"path": relative_path, "content": note.read_text(encoding="utf-8")})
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

    def do_PUT(self):
        if urlsplit(self.path).path != "/api/notes/file":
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
            validate_workspace(data)
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as error:
            self.send_json(400, {"error": str(error)})
            return

        connection = connect_database()
        try:
            with connection:
                connection.execute("DELETE FROM assignments")
                connection.execute("DELETE FROM quizzes")
                connection.execute("DELETE FROM quiz_classes")
                connection.execute("DELETE FROM classes")
                connection.executemany(
                    "INSERT INTO classes (id, name, instructor, details) VALUES (?, ?, ?, ?)",
                    [
                        (item["id"], item["name"], item.get("instructor", ""), item.get("details", ""))
                        for item in data["classes"]
                    ],
                )
                connection.executemany(
                    "INSERT INTO quiz_classes (quiz_id, class_id) VALUES (?, ?)",
                    list(data.get("quizClasses", {}).items()),
                )
                connection.executemany(
                    "INSERT INTO assignments (id, title, class_id, due_date, done) VALUES (?, ?, ?, ?, ?)",
                    [
                        (item["id"], item["title"], item["classId"], item.get("dueDate", ""), int(item["done"]))
                        for item in data["assignments"]
                    ],
                )
                connection.executemany(
                    "INSERT INTO quizzes (id, data) VALUES (?, ?)",
                    [(item["id"], json.dumps(item, ensure_ascii=False)) for item in data["quizzes"]],
                )
        except sqlite3.Error:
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
