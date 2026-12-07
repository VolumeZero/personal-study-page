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
- View assignment due dates and class events in a month calendar.
- Add timed lectures, labs, exams, and other events; set events to repeat weekly.
- Assign each class a color so its events are easy to tell apart.
- Practice the cabling safety quiz included in `frontend/data/cabling-safety-quiz-2026.json`.
- Import other quizzes as JSON, assign them to a class on import, and change that class later.
- The overview features a stable daily quiz pick from the quiz library.
- Export the included quiz JSON.
- Choose a color palette in Settings; the preference is saved in your browser.
- Write and preview Markdown notes in folders, stored as ordinary `.md` files.
- Classes, assignments, and imported quizzes are stored in SQLite in the project’s
  mounted `data/` directory.

The host directory `./data/` is bind-mounted to `/data` in the container. The
SQLite file is `./data/fieldnotes.sqlite3` on the host and
`/data/fieldnotes.sqlite3` in the container. Data survives container rebuilds
and `docker compose down`. Back it up by copying the database file; removing it
deletes the saved workspace.

Open **Calendar** to move between months, see assignment due dates, and add or
edit class events. Events have a start and end time and can repeat weekly; an
optional end date limits the repeats. Set a class color from **My classes** to
use that color for its calendar events.

The code is organized into `frontend/` (HTML, CSS, JavaScript, and bundled quiz
JSON) and `backend/` (the Python API server and its Dockerfile).

## Markdown notes

Open **Notes** in Fieldnotes to create folders and Markdown files. The editor
formats text inline as you write, with a toolbar for headings, emphasis, lists,
links, quotes, and code. Press **Ctrl+S** (or **Cmd+S** on Mac) to save, or use
the **Save** button. On wide screens, Notes uses the available page width; use
the close control in the file browser header to expand the editor, then use
**Show files** in the editor to bring the browser back. The **Refresh** button
reloads notes after you edit them in another app. Search looks for all entered
keywords in notes beneath the currently selected folder, including its
subfolders.

Notes are stored as ordinary `.md` files in the host folder `./notes/`, bind
mounted into the container at `/notes`. You can open, copy, back up, and sync
these files with other Markdown editors or NAS software. The `notes/` folder is
ignored by Git so your personal notes are not committed with the app.

To keep notes on a NAS, mount the NAS share on the Docker host, then set
`NOTES_DIR` to that mounted folder before starting Compose. For example, add
this to a `.env` file beside `docker-compose.yml`:

```env
NOTES_DIR=/mnt/nas/study-notes
```

Replace the example path with the actual mount path on your host. Ensure the
folder exists and is writable by the container before running
`docker compose up -d --build`. Back up notes using your NAS’s normal snapshot
or redundancy features. Keep the app on a trusted network; it has no
authentication.

On first load, the app migrates an existing browser-local workspace into SQLite
when the server database is empty. After that, the server database is the source
of truth and is shared by browsers accessing this app.

The app does not have authentication. Keep it on a trusted network and do not
port-forward or otherwise expose it to the public internet.

The quiz PDF did not include an answer key. The included key is inferred from the
question wording and general cabling knowledge; two course-specific questions are
marked for self-review. Check the ambiguous ladder-safety item and inferred answers
against your lecture notes or instructor.

## Create and add an AI-generated quiz

1. Give your AI the study PDF or notes and the instructions in [AI.md](./AI.md).
   Ask it to preserve the question order, avoid guessing uncertain answers, and
   return one valid JSON object without Markdown fences. For example:

   > Follow the attached AI.md instructions to convert this study material into
   > a Fieldnotes quiz. Preserve the questions and their order. Mark uncertain
   > answers for manual review. Return only the quiz JSON.

2. Save the generated file as
   `frontend/data/<descriptive-quiz-name>.json`. If your AI can edit this
   workspace, ask it to create the file at that path. Keep the existing
   `cabling-safety-quiz-2026.json` file unchanged.
3. In Fieldnotes, open **Quiz lab**, choose **Import JSON**, select the file from
   `frontend/data/`, and assign it to the correct class before importing.

The app validates and saves imported quizzes in SQLite at
`data/fieldnotes.sqlite3`. Merely placing a JSON file in `frontend/data/` does
not import it; use **Import JSON** to add it to your workspace.

## Quiz JSON format

Each quiz is a JSON object with a `title` and a non-empty `questions` array. Every
question has a `type` (`multiple-choice`, `boolean`, or `short-answer`) and `text`.
Multiple-choice and boolean questions also have `options`; questions are auto-graded
with `answer` (a string or array of accepted strings). Set `manualReview` to `true`
for a question that should be self-graded instead. Optional fields include `id`,
`category`, `description`, `source`, `explanation`, and `reviewPrompt`.

For detailed instructions and a complete example for AI-generated quizzes, see
[AI.md](./AI.md).
