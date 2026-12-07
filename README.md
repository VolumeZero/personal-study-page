# Fieldnotes Study Workspace

A small class organizer and quiz practice app for ICT / Networking. It runs in a
Docker container with a lightweight Python server and SQLite database.

## Run with Docker Compose

From this directory:

```sh
docker compose up -d --build
```

Open [http://localhost:8080](http://localhost:8080). Stop it with:

```sh
docker compose down
```

## What’s included

- Add, edit, and organize classes.
- Track assignments, due dates, and completion.
- Practice the cabling safety quiz included in `frontend/data/cabling-safety-quiz-2026.json`.
- Import other quizzes as JSON, assign them to a class on import, and change that class later.
- The overview features a stable daily quiz pick from the quiz library.
- Export the included quiz JSON.
- Classes, assignments, and imported quizzes are stored in SQLite in the project’s
  mounted `data/` directory.

The host directory `./data/` is bind-mounted to `/data` in the container. The
SQLite file is `./data/fieldnotes.sqlite3` on the host and
`/data/fieldnotes.sqlite3` in the container. Data survives container rebuilds
and `docker compose down`. Back it up by copying the database file; removing it
deletes the saved workspace.

The code is organized into `frontend/` (HTML, CSS, JavaScript, and bundled quiz
JSON) and `backend/` (the Python API server and its Dockerfile).

On first load, the app migrates an existing browser-local workspace into SQLite
when the server database is empty. After that, the server database is the source
of truth and is shared by browsers accessing this app.

The app does not have authentication. Keep it on a trusted network and do not
port-forward or otherwise expose it to the public internet.

The quiz PDF did not include an answer key. The included key is inferred from the
question wording and general cabling knowledge; two course-specific questions are
marked for self-review. Check the ambiguous ladder-safety item and inferred answers
against your lecture notes or instructor.

## Quiz JSON format

Each quiz is a JSON object with a `title` and a non-empty `questions` array. Every
question has a `type` (`multiple-choice`, `boolean`, or `short-answer`) and `text`.
Multiple-choice and boolean questions also have `options`; questions are auto-graded
with `answer` (a string or array of accepted strings). Set `manualReview` to `true`
for a question that should be self-graded instead. Optional fields include `id`,
`category`, `description`, `source`, `explanation`, and `reviewPrompt`.

For detailed instructions and a complete example for AI-generated quizzes, see
[AI.md](./AI.md).
