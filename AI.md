# Instructions for AI-Generated Fieldnotes Quizzes

Use this guide whenever converting a worksheet, PDF, or other study material into a quiz for the Fieldnotes app. The quiz importer accepts one JSON object per file.

## Output rules

- Return valid UTF-8 JSON: use double quotes, no comments, and no trailing commas.
- Preserve the source's question order and meaning. Do not invent, omit, or silently rewrite questions.
- Do not include form-only fields such as a student's name unless they are actual study questions.
- Use only answers explicitly provided by the source or that are unambiguous and reliably established.
- If an answer key is missing, a question depends on unavailable course notes, or choices are ambiguous, do not present a guess as fact. Use `manualReview: true` and explain what the learner should check in `reviewPrompt`.
- Add an `answerKeyNote` when the source has no answer key or when answers need verification. Keep uncertainty visible to the learner.
- When asked for a quiz file, output the JSON object itself without Markdown fences or surrounding prose. Mention any unresolved answer-key issues separately if appropriate.

## Quiz object

Required:

- `title`: non-empty string.
- `questions`: non-empty array of question objects.

Recommended optional quiz fields:

- `id`: stable, unique, lowercase identifier using hyphens.
- `category`, `description`, `source`, `answerKeyNote`: strings. `answerKeyNote` is shown as a warning in the quiz library.

## Question formats

Every question requires:

- `type`: exactly `multiple-choice`, `boolean`, or `short-answer`.
- `text`: non-empty string containing the question.

### Multiple choice

Include `options` as an array of at least two distinct strings. Set `answer` to the exact text of the one correct option. The app expects one choice, so use `manualReview` if the source makes more than one choice defensible.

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

## Complete example

```json
{
  "id": "networking-basics-01",
  "title": "Networking Basics",
  "category": "ICT / Networking",
  "description": "Review core networking terms.",
  "source": "Networking lecture notes",
  "answerKeyNote": "One question refers to class notes and should be self-reviewed.",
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
    }
  ]
}
```

## Before returning a quiz

1. Check that the entire file parses as JSON.
2. Check that each question has a supported `type` and non-empty `text`.
3. Check that multiple-choice and boolean questions have at least two string `options`.
4. For auto-graded questions, verify that `answer` is a string or an array of strings and, for choice questions, exactly matches one option.
5. Use `manualReview: true` rather than fabricating a key for uncertain, ambiguous, or course-specific answers.
6. Confirm the question count and order against the source material.
