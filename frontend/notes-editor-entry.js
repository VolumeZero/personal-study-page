import { Editor } from "@tiptap/core";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

window.createNotesEditor = (element, initialValue, onChange) => {
  return new Editor({
    element,
    extensions: [StarterKit, Markdown],
    content: initialValue,
    contentType: "markdown",
    editorProps: { attributes: { class: "tiptap-content" } },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown())
  });
};
