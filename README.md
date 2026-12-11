# Fieldnotes

Fieldnotes is a personal study workspace for classes, assignments, quizzes,
notes, and documents. It runs with Docker Compose and stores your data on the
host.

## Install

From the project directory, start Fieldnotes:

```sh
docker compose up -d
```

Open [http://localhost:8080](http://localhost:8080). The Compose setup pulls
`gavin1593/fieldnotes:latest` from Docker Hub and checks for an updated image
when you start the app.

To stop Fieldnotes:

```sh
docker compose down
```

Your workspace data remains in the host folders after the container stops or
is recreated.

## Data and backups

By default, Docker Compose stores files in these folders beside the Compose
configuration:

| Host folder | Contents |
| --- | --- |
| `data/` | SQLite workspace database and quiz images |
| `notes/` | Markdown notes |
| `documents/` | Uploaded documents |

Back up these folders to preserve your workspace. To use different locations
for notes or documents, set `NOTES_DIR` or `DOCUMENTS_DIR` in `.env`. For
example:

```env
NOTES_DIR=/mnt/nas/study-notes
DOCUMENTS_DIR=/mnt/nas/study-documents
```

Create the folders first and ensure Docker can write to them.

## Features

- Organize classes, assignments, and calendar events.
- Create, import, edit, and export quizzes. Resume saved attempts, review best
  results, and practice missed questions.
- Write Markdown notes, drag and drop `.md` files into Notes to import them, and
  browse documents by class.
- Convert Word documents and images to PDF.
- Use separate IPv4 and IPv6 calculators; the IPv4 tools also classify addresses, convert subnet masks, and plan VLSM allocations.
- Customize the dashboard and choose from 15 color themes.

## Quiz imports

For AI-generated quizzes, follow the format and package instructions in
[AI.md](./AI.md). A `.quiz` package is a ZIP file containing `quiz.json` and,
optionally, an `images/` folder.

In Fieldnotes, open **Quiz lab**, choose **Import quiz**, select a class and the
`.quiz` file, then confirm the import.

## Optional Collabora editing

Configure Collabora under **Settings → Collabora Online**. Fieldnotes, the
Collabora URL, and the WOPI base URL must use HTTPS. The Collabora URL must be
reachable from your browser, and the WOPI base URL must be reachable by the
Collabora server. Use the same unique WOPI secret in Fieldnotes and Collabora,
then select **Test connection**.

Collabora is optional; file browsing and downloads work without it. Fieldnotes
has no sign-in, so keep it and the Collabora server on a trusted network and
do not expose the app publicly.

## Install as a PWA

For installation and offline app-shell support, open Fieldnotes over HTTPS.
Workspace data and API actions still require a network connection. On iOS,
open Fieldnotes in Safari, tap **Share**, then **Add to Home Screen**.
