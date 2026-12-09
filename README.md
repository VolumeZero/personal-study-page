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

Fieldnotes can be installed from a supported browser and caches its app shell for
offline startup. Workspace data and all API actions still require a connection;
private data is not cached by the service worker. For devices other than the
Docker host, use HTTPS (for example, through a reverse proxy) to enable PWA
installation and service workers. On iOS, use Safari’s Share menu and choose
“Add to Home Screen.”

## What’s included

- Add, edit, and organize classes.
- Track assignments, due dates, and completion.
- View assignments grouped by class in the Assignments tab.
- Add optional notes and school website links to assignments; edit them later.
- View assignment due dates and class events in a month calendar.
- Add timed lectures, labs, exams, and other events; set events to repeat weekly.
- Assign each class a color so its events are easy to tell apart.
- Practice the built-in cabling safety quiz, which is stored in SQLite.
- Shuffle multiple-choice choices for each practice attempt; paused quizzes keep their choice order when resumed.
- Import other quizzes as `.quiz` packages, assign them to a class on import, and change that class later.
- Edit quiz titles, question wording, options, answers, AI footnotes, and review notes in Quiz Lab; questions can be added or removed.
- Convert DOCX documents or combine up to 20 JPG, PNG, GIF, WebP, BMP, or TIFF images into a multi-page PDF from File converter; add images in batches, reorder pages with touch-friendly controls (100 MB total), choose a PDF name, and run conversion locally in the app container.
- Best quiz results are saved in SQLite and can be reviewed from each quiz card after completing a practice run.
- Filter quizzes by class, delete individual quizzes, or delete all quizzes assigned to a class.
- Deleting a class also removes its assignments, calendar events, and assigned quizzes.
- The overview features a stable daily quiz pick from the quiz library.
- The overview class summary counts open assignments, assignments due today, and assignments due this week.
- Customize the overview grid in Settings by showing, hiding, reordering, and resizing widgets for a weekly schedule, pinned notes, assignments, classes, and quick actions.
- Pin Markdown notes from the Notes browser for one-click access from the overview.
- Export any quiz as an individual `.quiz` package from its quiz card.
- Save an in-progress quiz and resume it later from Quiz Lab; progress is saved in SQLite.
- Create quizzes manually, save incomplete quiz drafts, and finish them later from Quiz Lab; drafts are saved in SQLite.
- Choose from 15 color palettes in Settings; your selection is saved in SQLite and follows your workspace across devices.
- Open mobile navigation from the top bar and choose whether its drawer opens on the left or right in Settings.
- View server uptime, disk usage for the app data volume, and SQLite database size in the navigation sidebar.
- Write and preview Markdown notes in folders, stored as ordinary `.md` files. Export any note as a `.md` file. Paste images into a note, resize them by dragging their corners, and keep the image files stored with the notes.
- Browse and jump between note headings with the desktop outline panel.
- Classes, assignments, quizzes, quiz drafts, paused quiz progress, theme selection,
  dashboard layout, pinned notes, and best quiz results are stored in SQLite in
  the project’s mounted `data/` directory.

The host directory `./data/` is bind-mounted to `/data` in the container. The
SQLite file is `./data/fieldnotes.sqlite3` on the host and
`/data/fieldnotes.sqlite3` in the container. Data survives container rebuilds
and `docker compose down`. Back it up by copying the database file; removing it
deletes the saved workspace.

On the first launch after this update, saved themes, quiz drafts, and paused quiz
progress are migrated from this browser into SQLite. The old browser keys are
removed after the server confirms the migration.

The built-in cabling quiz is added to SQLite automatically if it is not already
there. Imported quizzes are stored in SQLite, and quiz package images are stored
on disk under `data/quizzes/`. The entire `data/` directory is already
bind-mounted to `/data` in Docker, so those images are available on the host at
`./data/quizzes/`.

To add an image while creating or editing a quiz, use **Choose image from
device** on the question and enter an accessible image description. The image
is uploaded into that quiz's `images/` folder and included in `.quiz` exports.
You can also copy files into the matching folder under `data/quizzes/` (find it
by the quiz ID prefix) and set the question's `image` field to a path relative
to `images/`.

Open **Calendar** to move between months, see assignment due dates, and add or
edit class events. Events have a start and end time and can repeat weekly; an
optional end date limits the repeats. Set a class color from **My classes** to
use that color for its calendar events.

The code is organized into `frontend/` (HTML, CSS, JavaScript, and bundled quiz
JSON) and `backend/` (the Python API server and its Dockerfile).

## Markdown notes

Open **Notes** in Fieldnotes to create folders and Markdown files. The editor
formats text inline as you write, with a toolbar for headings, emphasis, lists,
links, quotes, and code. Press **Ctrl+Z** to undo and **Ctrl+Y** to redo edits.
Press **Ctrl+S** (or **Cmd+S** on Mac) to save, or use the **Save** button. On
wide screens, Notes uses the available page width; use
the close control in the file browser header to expand the editor, then use
**Show files** in the editor to bring the browser back. The **Refresh** button
reloads notes after you edit them in another app. Search looks for all entered
keywords in notes beneath the currently selected folder, including its
subfolders. Creating a class also creates a matching top-level notes folder;
class folders use their assigned class colors in the file browser. Slashes in
class names appear as hyphens in folder names. Class names must be
unique, ignoring case. Delete notes or folders from the file browser; deleting a folder
also permanently deletes everything inside it after confirmation. Notes scroll
areas use a theme-matched custom scrollbar.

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
   return one valid `quiz.json` object without Markdown fences. For example:

   > Follow the attached AI.md instructions to convert this study material into
   > a Fieldnotes quiz package. Preserve the questions and their order. Mark uncertain
   > answers for manual review. Return only the quiz.json content.

2. Save the quiz as a `.quiz` package (ZIP archive) with `quiz.json` at the root
   and optional files under `images/`.
3. In Fieldnotes, open **Quiz lab** and press **Import quiz**. Choose the class
   and `.quiz` file in the dialog, then press **Import quiz** to confirm.

The app validates and saves imported quizzes in SQLite at
`data/fieldnotes.sqlite3`, and stores image files under `data/quizzes/`. The
package file can stay anywhere on your device; selecting it in Quiz Lab imports
it to your workspace.

## Quiz package format

Each `.quiz` file is a ZIP archive with:

- `quiz.json` (required): a quiz JSON object with a `title` and a non-empty `questions` array.
- `images/` (optional): image files used by quiz questions.

Every question has a `type` (`multiple-choice`, `boolean`, or `short-answer`) and
`text`. Multiple-choice and boolean questions also have `options`; questions are
auto-graded with `answer` (a string or array of accepted strings). Set `manualReview`
to `true` for a question that should be self-graded instead. Optional fields include
`id`, `category`, `description`, `source`, `explanation`, and `reviewPrompt`.
For image questions, use `image` (path relative to `images/`) and `imageAlt`
(required when `image` is present).

For detailed instructions and a complete example for AI-generated quizzes, see
[AI.md](./AI.md).
