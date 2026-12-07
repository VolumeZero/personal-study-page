import json
import logging
import os
import sqlite3
from contextlib import closing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


WEB_ROOT = Path(__file__).resolve().parent.parent / "frontend"
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", "/data/fieldnotes.sqlite3"))
MAX_REQUEST_SIZE = 5 * 1024 * 1024


def connect_database():
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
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

    def do_GET(self):
        path = urlsplit(self.path).path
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

    def do_PUT(self):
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
