# Instructions for AI-Generated Fieldnotes Quizzes

Use this guide whenever converting a worksheet, PDF, or other study material into a quiz for the Fieldnotes app. The preferred deliverable is a ready-to-import `.quiz` file. A raw `quiz.json` file is also importable.

## Output rules

- Create a downloadable `.quiz` ZIP package containing `quiz.json` whenever your tools support creating files.
- If you cannot create a downloadable `.quiz`, return the raw valid UTF-8 JSON for `quiz.json` so the user can import it directly. Use double quotes, no comments, and no trailing commas.
- Do not ask the user to build a ZIP, rename files, or manage package contents.
- Preserve the source's question order and meaning. Do not invent, omit, or silently rewrite questions.
- Do not include form-only fields such as a student's name unless they are actual study questions.
- Use only answers explicitly provided by the source or that are unambiguous and reliably established.
- If an answer key is missing, a question depends on unavailable course notes, or choices are ambiguous, do not present a guess as fact. Use `manualReview: true` and explain what the learner should check in `reviewPrompt`.
- For self-review questions, set `manualReview` to `true` and omit `answer`; do not use `null` for either field. `manualReview` must be a boolean, and unanswered select-all questions still need the `multiple-select` type.
- During import, Fieldnotes automatically marks a question for self-review when its answer is missing, null, blank, or an empty/blank-only array. Still label self-review questions explicitly and include a useful `reviewPrompt` whenever possible.
- When a question depends on a figure or exhibit, use available tools to extract it from the supplied source or fetch it from an authorized, freely redistributable source when capable. If you obtain the image and can create a `.quiz` package, include the image in the package and link it to the question using the image fields below.
- If you cannot obtain an image, or cannot package it, tell the user which question needs it and to attach it after import using that question's Edit function. Do not ask the user to modify the quiz file or package.
- Add an `answerKeyNote` when the source has no answer key or when answers need verification. Keep uncertainty visible to the learner.
- For an image included in a `.quiz` package, add `image` and `imageAlt` to its question. `image` is the image's path relative to the package's `images/` directory; `imageAlt` is a concise, neutral description of visible details that does not reveal or hint at the answer.
- When asked for a quiz, prefer returning the completed `.quiz` file. If file creation is unavailable, return the raw JSON object without Markdown fences. If an image cannot be included, add a separate note identifying each question and direct the user to attach its image through Edit after import; keep that note outside the JSON.

## `.quiz` file

A `.quiz` file is a ZIP package containing `quiz.json`. Create this file for the user when your tools support file creation. The app also imports raw `quiz.json` directly.

## Quiz object

Required:

- `title`: non-empty string.
- `questions`: non-empty array of question objects.

Recommended optional quiz fields:

- `id`: stable, unique, lowercase identifier using hyphens.
- `category`, `description`, `source`, `answerKeyNote`: strings. `answerKeyNote` is shown as a warning in the quiz library.
- `exportedBy`: app-managed exporter username. Preserve this field if it is already present in an imported quiz; do not invent or replace it.

## Question formats

Every question requires:

- `type`: exactly `multiple-choice`, `multiple-select`, `boolean`, or `short-answer`.
- `text`: non-empty string containing the question.

### Multiple choice

Include `options` as an array of at least two distinct strings. Set `answer` to the exact text of the one correct option. The app expects one choice, so use `manualReview` if the source makes more than one choice defensible.

### Select all that apply

Use `type: "multiple-select"` when more than one option is correct and the learner must tick every correct choice. Include `options` as an array of at least two distinct strings and `answer` as a non-empty array containing every correct option's exact text. The order of strings in `answer` does not matter. The learner must select the complete correct set; selecting only some correct choices or any incorrect choice is marked wrong (there is no partial credit).

You may optionally add `maxSelections` to set the maximum number of choices the learner can select. It must be a positive integer no greater than the number of options and at least the number of correct answers. Omit `maxSelections` when the question has no selection limit.

If the correct set is uncertain or ambiguous, use `manualReview: true` and explain what the learner should check in `reviewPrompt` instead of guessing.

### True / false

Use `type: "boolean"`, `options: ["True", "False"]`, and set `answer` to exactly `"True"` or `"False"`.

### Short answer

Set `answer` to one string or an array of accepted answer strings. The app compares the full answer after ignoring letter case, punctuation, and repeated whitespace; it does not grade by keywords or semantic similarity. Include meaningful equivalent phrasings as separate accepted strings, and don't add variants that change the meaning.

If the answer cannot be reliably determined, use `manualReview: true` instead of `answer`. Add a `reviewPrompt` that points the learner to the right source or course notes.

## Optional question fields

- `id`: stable question identifier, such as `q1`.
- `explanation`: short answer rationale or study note, shown with quiz results.
- `manualReview`: boolean. Set to `true` to let the learner self-grade; an `answer` is not required.
- `reviewPrompt`: guidance shown for a self-review question.
- `maxSelections`: for `multiple-select` questions only, an optional positive integer limiting the number of choices the learner can select. It must not exceed the number of `options` and must be at least the number of correct answers. Omit it for unlimited selections.

## Image handling

- When the source refers to an exhibit, keep its label or number in the question text so the user can match it to the correct question.
- If available, extract the image from the supplied source or use an external image only when its reuse is authorized (for example, public domain, a redistribution license, or explicit permission). Do not bypass access restrictions or use images with unclear rights.
- If you obtain an image and can create a `.quiz` package, include the image at `images/<filename>` in the ZIP and set the matching question's `image` to `<filename>` and `imageAlt` to a concise, objective description of visible details. Do not name or identify the correct answer, explain what the image demonstrates, or include hints that could give the answer away. For example, for an identification question, describe visible shapes, colors, or layout rather than naming the object. `image: "exhibit-1.png"` refers to `images/exhibit-1.png` in the package. Ensure every image path in `quiz.json` matches a packaged file.
- If you cannot obtain or package an image, still create the quiz without a placeholder image reference. Clearly identify the question that needs an image and tell the user to import the quiz, open that question's Edit function, and attach the image there. Do not ask the user to modify ZIP contents.
- If an answer cannot be confirmed from the provided material, use `manualReview: true` and add a `reviewPrompt` telling the learner exactly what to verify in the source or course notes. The user can confirm uncertain answers against their course material.

## Complete example

```json
{
  "id": "networking-basics-01",
  "title": "Networking Basics",
  "category": "ICT / Networking",
  "description": "Review core networking terms.",
  "source": "Networking lecture notes",
  "answerKeyNote": "One question refers to course notes and should be self-reviewed.",
  "questions": [
    {
      "id": "q1",
      "type": "multiple-choice",
      "text": "Which device forwards traffic between networks?",
      "options": ["Switch", "Router", "Patch panel"],
      "answer": "Router",
      "explanation": "A router forwards packets between different networks."
    },
    {
      "id": "q2",
      "type": "boolean",
      "text": "A patch panel is a passive component.",
      "options": ["True", "False"],
      "answer": "True"
    },
    {
      "id": "q3",
      "type": "short-answer",
      "text": "What does this course identify as the applicable cabling standard?",
      "manualReview": true,
      "reviewPrompt": "Check the standard named in your lecture notes; it is not stated in the supplied source."
    },
    {
      "id": "q4",
      "type": "multiple-choice",
      "text": "Which diagram in Exhibit 1 shows a star topology?",
      "options": ["A", "B", "C", "D"],
      "answer": "B"
    },
    {
      "id": "q5",
      "type": "multiple-select",
      "text": "Which are private IPv4 address ranges?",
      "options": ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "192.0.2.0/24"],
      "answer": ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"],
      "maxSelections": 3
    }
  ]
}
```

## Before returning a quiz

1. Check that the entire file parses as JSON.
2. Check that each question has a supported `type` and non-empty `text`.
3. Check that multiple-choice, multiple-select, and boolean questions have at least two distinct string `options`.
4. For auto-graded questions, verify that `answer` is a string or an array of strings. A multiple-choice answer must exactly match one option; a multiple-select answer must be a non-empty array of unique options and include the complete correct set.
5. If a multiple-select question includes `maxSelections`, verify that it is a positive integer, is no greater than the number of options, and is at least the number of correct answers.
6. If images are included in a `.quiz` package, verify each question's `image` path matches a file under `images/` and has a non-empty `imageAlt`. If an image could not be included, identify the question and direct the user to attach it through Edit after import.
7. Use `manualReview: true` rather than fabricating a key for uncertain, ambiguous, or course-specific answers.
8. Confirm the question count and order against the source material.
