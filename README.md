# Fieldnotes Study Workspace

Fieldnotes is a class organizer and quiz practice app for students. It
runs in Docker with a lightweight Python server and SQLite database.

Made with GPT-6 Luna.

## Get started

### Start the app

The Docker image is published to Docker Hub as `gavin1593/fieldnotes:latest`
when changes are pushed to `main`. Wait for the GitHub Actions publish workflow
to succeed before installing or updating. If the Docker Hub repository is
private, log in on the Docker host with `docker login` first.

The repository ignores `docker-compose.yml` so each installation can keep its
own configuration. For a standard install, create a local `docker-compose.yml`
in the project directory with this configuration:

```yaml
services:
  study:
    image: gavin1593/fieldnotes:latest
    pull_policy: always
    ports:
      - "8080:8000"
    volumes:
      - ./data:/data
      - ${NOTES_DIR:-./notes}:/notes
      - ${DOCUMENTS_DIR:-./documents}:/documents
    restart: unless-stopped
```

From the project directory, start the app:

```sh
docker compose up -d
```

Compose checks Docker Hub for the latest image each time you run this command
and replaces the container if the image has changed. Workspace data, notes, and
documents remain in the mounted host directories.

Open [http://localhost:8080](http://localhost:8080). Stop the app with:

```sh
docker compose down
```

### Install as a PWA

Fieldnotes can be installed from a supported browser and caches its app shell for
offline startup. Workspace data and API actions still require a connection;
private data is not cached by the service worker.

- Use HTTPS (for example, through a reverse proxy) on devices other than the
  Docker host to enable PWA installation and service workers.
- On iOS, open Fieldnotes in Safari, tap Share, and choose **Add to Home Screen**.

## Features

### Classes and assignments

- Add, edit, and organize classes.
- Assign colors to classes for easier recognition in the calendar and notes.
- Track assignment due dates and completion.
- View assignments grouped by class.
- Add optional notes and school website links to assignments, and edit them later.
- Deleting a class also removes its assignments, calendar events, and assigned
  quizzes.

### Calendar

- View class events and assignment due dates in a month calendar.
- Add and edit timed lectures, labs, exams, and other events.
- Set events to repeat weekly, with an optional end date.
- Use class colors to distinguish calendar events.

### Quiz lab

- Learn how to quickly build quizzes with an AI assistant.
- Import `.quiz` packages.
- Assign imported quizzes to a class, and change the class later.
- Create quizzes manually and save incomplete drafts to finish later.
- Edit quiz titles, questions, options, answers, AI footnotes, and review notes;
  add or remove questions.
- Filter quizzes by class, delete individual quizzes, or delete all quizzes
  assigned to a class.
- Export a quiz as an individual `.quiz` package. For sharing or backup purposes.
- Automatically save quiz answers and question position, and resume
  in-progress attempts even after navigating away.
- Browse the Notes and Documents folders by default, or search and preview files
  from inside an active quiz.
- View Collabora-supported documents read-only inside a quiz; open the Documents
  workspace to edit them.
- Review best results from each quiz card.

### Overview and customization

- See a stable daily quiz pick from the quiz library.
- View class and assignment counts, including open assignments, assignments due
  today, and assignments due this week.
- Customize the overview in Settings:
  - Show or hide widgets.
  - Reorder and resize widgets.
  - Choose from the weekly schedule, pinned notes, assignments, classes, and
    quick actions.
- Pin Markdown notes for one-click access from the overview.

### Notes

- Write and preview Markdown notes in folders; export notes as `.md` files.
- Format notes with a toolbar for headings, emphasis, lists, links, quotes, and
  code.
- Undo with **Ctrl+Z**, redo with **Ctrl+Y**, and save with **Ctrl+S** (or
  **Cmd+S** on Mac) or the **Save** button.
- Paste images into notes, resize them by dragging their corners, and store the
  image files with the notes.
- Search all keywords in notes beneath the selected folder, including
  subfolders.
- Refresh notes after editing them in another app.
- Browse and jump between note headings with the desktop outline panel.
- Creating a class also creates a matching top-level notes folder. Class folders
  use their assigned class colors; slashes in class names appear as hyphens in
  folder names.
- Class names must be unique, ignoring case.
- Delete notes or folders from the file browser. Deleting a folder permanently
  deletes everything inside it after confirmation.

### Documents

- Store documents in a separate, mountable document library.
- Upload files up to 100 MB each by selecting or dragging them into the library,
  create folders, download files, and delete files or folders.
- Open the linked Notes folder to edit saved Markdown notes in the Notes workspace.
- See the total size of the document library and the free space on its volume.
- Preview Markdown files with the existing Markdown renderer and PDFs in the
  browser.
- Optionally edit supported office formats in an existing Collabora Online
  server. Without Collabora configuration, the library and file operations
  remain available; office files can still be downloaded.

### File converter

- Convert DOCX documents to PDF.
- Combine up to 20 JPG, PNG, GIF, WebP, BMP, or TIFF images into a multi-page
  PDF.
- Add images in batches and reorder pages with touch-friendly controls.
- Upload up to 100 MB total for an image-to-PDF conversion.
- Choose an output PDF name.
- Run conversions locally in the app container.

### Settings and server status

- Choose from 15 color palettes; the selection is saved with the workspace and
  follows it across devices.
- Open mobile navigation from the top bar and choose whether the drawer opens
  on the left or right.
- View server uptime, disk usage for the app data volume, and SQLite database
  size in the navigation sidebar.

## Storage and backups

### SQLite workspace data

Classes, assignments, quizzes, quiz drafts, paused quiz progress, theme
selection, dashboard layout, pinned notes, and best quiz results are stored in
SQLite in the project’s mounted `data/` directory.

- The host directory `./data/` is bind-mounted to `/data` in the container.
- The database is `./data/fieldnotes.sqlite3` on the host and
  `/data/fieldnotes.sqlite3` in the container.
- Data survives container rebuilds and `docker compose down`.
- Back up the workspace by copying the database file. Removing it deletes the
  saved workspace.
- On first load, an existing browser-local workspace is migrated into SQLite
  when the server database is empty. After migration, the server database is the
  source of truth shared by browsers accessing the app.
- Saved themes, quiz drafts, and paused quiz progress are migrated from the
  browser into SQLite when needed. The old browser keys are removed after the
  server confirms the migration.

### Quiz images

Imported quizzes are stored in SQLite, and quiz package images are stored under
`data/quizzes/` on the host (`/data/quizzes/` in Docker).

- In the quiz editor, choose **Choose image from device** and enter an
  accessible image description.
- Images are uploaded to that quiz's `images/` folder and included in `.quiz`
  exports.
- Alternatively, copy files into the matching folder under `data/quizzes/`
  (find it by the quiz ID prefix) and set the question's `image` field to a path
  relative to `images/`.

### Markdown note files

Notes are ordinary `.md` files stored in the host folder `./notes/`, which is
bind-mounted into the container at `/notes`.

- Open, copy, back up, or sync these files with other Markdown editors or NAS
  software.
- The `notes/` folder is ignored by Git so personal notes are not committed.
- To use a NAS, mount its share on the Docker host and set `NOTES_DIR` to the
  mounted folder before starting Compose. For example, add this to a `.env` file
  beside your local `docker-compose.yml`:

  ```env
  NOTES_DIR=/mnt/nas/study-notes
  ```

- Replace the example with the actual host mount path. Ensure the folder exists
  and is writable by the container before running
  `docker compose up -d`.
- Use the NAS's normal snapshot or redundancy features to back up notes.

### Document library

Documents are stored under the host folder `./documents/`, bind-mounted into
the container at `/documents`.

- Set `DOCUMENTS_DIR` in `.env` to use another host folder or mounted NAS share.
- Ensure the host folder exists and is writable by the container.
- Back up documents using the host filesystem or NAS's normal backup features.

#### Optional Collabora Online editing

Configure Collabora in **Settings → Collabora Online**:

- Open Fieldnotes over HTTPS to use Collabora. Opening it from an HTTP address
  disables Collabora even if the server is otherwise configured.
- Both the Collabora server URL and WOPI base URL must use HTTPS. The Collabora
  URL must be reachable from the user's browser, and the WOPI base URL must be
  reachable from the Collabora server.
- Enter the same unique, random WOPI secret (at least 32 characters) in
  Fieldnotes and Collabora. Fieldnotes does not reveal the saved secret again;
  leave the field blank to keep it, or use the checkbox to clear it.
- Save the settings, then use **Test connection** to check Collabora discovery,
  its advertised version, and DOCX edit support. This test runs from Fieldnotes;
  it cannot confirm that Collabora can reach the WOPI base URL.
- Single-click an office file to preview it; double-click a supported office
  file to open it directly in Collabora. Opening a supported document shows
  whether Collabora is ready. If its configuration or launch fails, the
  document pane shows a notice with a shortcut to Settings and a retry option.
- Configure Collabora to allow the Fieldnotes host as a WOPI host. Ensure both
  HTTPS endpoints are trusted and reachable by their respective clients.

Settings are stored in the SQLite database under `/data`, so they persist
across container restarts. The current Compose file does not pass
`COLLABORA_URL`, `WOPI_BASE_URL`, or `WOPI_SECRET`; do not add them to `.env`.
When upgrading an older Compose setup, its existing environment mappings can
seed database settings that do not exist yet. Verify the values in Settings
before removing those legacy mappings. Fieldnotes WOPI access tokens expire
after 10 hours, avoiding an immediate expiry warning while retaining a finite
token lifetime. Only supported office file types show the Collabora editor
option.

The app has no sign-in and stores the WOPI secret in its SQLite database. Keep
Fieldnotes and Collabora on a trusted private network, protect the `/data`
volume, and do not expose the app publicly.

## Security

Fieldnotes does not have authentication. Keep it on a trusted network; do not
port-forward or otherwise expose it to the public internet.

## Create and import an AI-generated quiz

1. Give your AI the study PDF or notes and the instructions in [AI.md](./AI.md).
   Ask it to preserve question order, avoid guessing uncertain answers, and
   return one valid `quiz.json` object without Markdown fences. For example:

   > Follow the attached AI.md instructions to convert this study material into
   > a Fieldnotes quiz package. Preserve the questions and their order. Mark
   > uncertain answers for manual review. Return only the quiz.json content.

2. Save the quiz as a `.quiz` package (ZIP archive) with `quiz.json` at the root
   and optional files under `images/`.
3. In Fieldnotes, open **Quiz lab** and press **Import quiz**. Choose the class
   and `.quiz` file in the dialog, then press **Import quiz** to confirm.

The app validates and saves imported quizzes in SQLite at
`data/fieldnotes.sqlite3`, and stores image files under `data/quizzes/`. The
package file can stay anywhere on your device; selecting it in Quiz Lab imports
it to your workspace.

### Quiz package format

Each `.quiz` file is a ZIP archive containing:

- `quiz.json` (required): a quiz JSON object with a `title` and a non-empty
  `questions` array.
- `images/` (optional): image files used by quiz questions.

Every question has a `type` (`multiple-choice`, `boolean`, or `short-answer`)
and `text`.

- Multiple-choice and boolean questions also have `options`.
- Auto-graded questions use `answer` (a string or an array of accepted strings).
- Set `manualReview` to `true` for a question that should be self-graded.
- Optional fields include `id`, `category`, `description`, `source`,
  `explanation`, and `reviewPrompt`.
- For image questions, use `image` (a path relative to `images/`) and
  `imageAlt` (required when `image` is present).

For detailed instructions and a complete example for AI-generated quizzes, see
[AI.md](./AI.md).

## Project layout

- `frontend/`: HTML, CSS, JavaScript.
- `backend/`: Python API server and its Dockerfile.
