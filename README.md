# Fieldnotes

Fieldnotes is a personal study workspace for courses, assignments, quizzes,
notes, and documents. It runs with Docker Compose and stores your data on the
host. It is tailored for students in Networking and CCNA courses, with built-in
networking tools and study workflows.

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

By default, Docker Compose stores files in folders beside the Compose
configuration:

| Host folder | Container folder | Contents |
| --- | --- | --- |
| `data/` | `/data` | SQLite workspace database and quiz images |
| `notes/` | `/notes` | Markdown notes |
| `documents/` | `/documents` | Uploaded documents |

To use other host locations, set `DATA_DIR`, `NOTES_DIR`, or `DOCUMENTS_DIR`
before starting Compose. Docker Compose also accepts these values from a
`.env` file in the project directory. Back up these folders to preserve your
workspace.

## Features

- Organize courses, assignments, and calendar events.
- Create, import, edit, and export quizzes. Resume saved attempts, review best
  results, and practice missed questions.
- Write Markdown notes, drag and drop `.md` files into Notes to import them, and
  browse documents by course.
- Convert Word documents and images to PDF.
- Use separate IPv4 and IPv6 calculators; the IPv4 tools also classify addresses, convert subnet masks, and plan VLSM allocations.
- Customize the dashboard and choose from 15 color themes.

## Quiz imports

To generate a quiz with AI, give the AI
[AI.md](./AI.md) together with the PDF, worksheet, notes, or other source
material. Fieldnotes supports both a `.quiz` package and a raw JSON quiz file:

- A `.quiz` package is a ZIP file containing `quiz.json` and, optionally, an
  `images/` folder.
- A raw `.json` file containing the quiz object is also supported. AI agents
  may provide this format when no images are needed or when they cannot create
  a `.quiz` package.

In Fieldnotes, open **Quiz lab**, choose **Import quiz**, select a course and the
`.quiz` or `.json` file, then confirm the import.

Quizzes can also be exported from the quiz library as shareable `.quiz` files,
including quiz assets such as images when present. These files can be shared
with others and imported into another Fieldnotes workspace.

## Optional Collabora editing

Collabora Online is optional and allows supported office documents to be edited
directly in Fieldnotes. Fieldnotes must use HTTPS, typically through a reverse
proxy, and the Collabora server URL and WOPI base URL must also use HTTPS.

Under **Settings → Collabora Online**:

1. Enter the browser-reachable Collabora URL, such as
   `https://office.example.com`.
2. Enter the WOPI base URL reachable by Collabora, such as
   `https://fieldnotes.example.com`.
3. Enter the same WOPI secret in Fieldnotes and Collabora.
4. Save the settings and select **Test connection**.

Back up the data volume and keep Fieldnotes and Collabora private. Do not expose
them publicly without HTTPS and authentication.

## Authentication

Fieldnotes uses one owner account. On the first visit, choose a username and
create a password. Usernames must be 3–32 characters and can contain only
letters, numbers, underscores, and hyphens. Passwords must be at least 8
characters and include a letter, a number, and a special character.

You can change the username or password under **Account**, opened from the
profile menu in the top-right corner. Username and password changes require
confirmation with the current password.

Changing the password keeps the current session active and signs out other
sessions. Use the profile menu in the top-right corner to sign out. If the
password is forgotten, it must be reset by an administrator with access to the
server and database; password reset is not exposed in the app.

## Install as a PWA

For installation and offline app-shell support, open Fieldnotes over HTTPS.
Workspace data and API actions still require a network connection. On iOS,
open Fieldnotes in Safari, tap **Share**, then **Add to Home Screen**.
