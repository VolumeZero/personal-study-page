import { Editor } from "@tiptap/core";
import { Markdown } from "@tiptap/markdown";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";

const MAX_PASTED_IMAGE_SIZE = 20 * 1024 * 1024;
const NOTES_IMAGE_EXTENSION = Image.extend({
  renderMarkdown: (node) => {
    const { src, alt, title, width, height } = node.attrs ?? {};
    const dimension = (value) => {
      const number = Number(value);
      return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
    };
    const imageWidth = dimension(width);
    const imageHeight = dimension(height);
    if (!imageWidth && !imageHeight) {
      return title ? `![${alt ?? ""}](${src ?? ""} "${title}")` : `![${alt ?? ""}](${src ?? ""})`;
    }
    const attribute = (name, value) => value == null
      ? ""
      : ` ${name}="${String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}"`;
    return `<img${attribute("src", src)}${attribute("alt", alt ?? "")}${attribute("title", title)}${attribute("width", imageWidth)}${attribute("height", imageHeight)} />`;
  }
});

function getPastedImageFiles(clipboardData) {
  const itemFiles = [...(clipboardData?.items ?? [])]
    .filter((item) => item.kind === "file" && item.type.toLowerCase().startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (itemFiles.length) return { files: itemFiles };

  const clipboardFiles = [...(clipboardData?.files ?? [])]
    .filter((file) => file.type.toLowerCase().startsWith("image/"));
  if (clipboardFiles.length) return { files: clipboardFiles };

  const html = clipboardData?.getData("text/html") ?? "";
  if (!html) return { files: [] };
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const embeddedImages = [...parsed.querySelectorAll("img[src^='data:image/']")];
  if (!embeddedImages.length) return { files: [] };
  const files = [];
  for (const image of embeddedImages) {
    const match = image.getAttribute("src")?.match(/^data:(image\/[a-z0-9.+-]+);base64,([\da-z+/=\s]+)$/i);
    if (!match || !["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"].includes(match[1].toLowerCase())) {
      return { files: [], error: new Error("Pasted images must be PNG, JPEG, GIF, WebP, or BMP.") };
    }
    if (match[2].length > Math.ceil(MAX_PASTED_IMAGE_SIZE * 4 / 3) + 4) {
      return { files: [], error: new Error("Pasted images must be 20 MiB or smaller.") };
    }
    try {
      const binary = atob(match[2].replace(/\s/g, ""));
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      if (bytes.length > MAX_PASTED_IMAGE_SIZE) {
        return { files: [], error: new Error("Pasted images must be 20 MiB or smaller.") };
      }
      files.push(new File([bytes], "pasted-image", { type: match[1].toLowerCase() }));
    } catch (error) {
      return { files: [], error: new Error("Could not decode the pasted image.", { cause: error }) };
    }
  }
  return { files };
}

window.createNotesEditor = (element, initialValue, onChange, onImagePaste) => {
  const editor = new Editor({
    element,
    extensions: [
      StarterKit,
      NOTES_IMAGE_EXTENSION.configure({
        allowBase64: false,
        resize: {
          enabled: true,
          directions: ["top-left", "top-right", "bottom-left", "bottom-right"],
          minWidth: 64,
          minHeight: 48,
          alwaysPreserveAspectRatio: true
        }
      }),
      TableKit,
      Markdown
    ],
    content: initialValue,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "tiptap-content" },
      handleKeyDown: (view, event) => {
        if (event.key !== "Tab") return false;
        if (editor.isActive("table")) {
          event.preventDefault();
          if (event.shiftKey) editor.commands.goToPreviousCell();
          else editor.commands.goToNextCell();
          return true;
        }
        if (editor.isActive("bulletList") || editor.isActive("orderedList")) {
          event.preventDefault();
          if (event.shiftKey) editor.commands.liftListItem("listItem");
          else editor.commands.sinkListItem("listItem");
          return true;
        }
        event.preventDefault();
        if (event.shiftKey) {
          const { from, $from } = view.state.selection;
          const textBefore = $from.parent.textBetween(0, $from.parentOffset, "\n", "\n");
          const leadingWhitespace = textBefore.match(/^(?: {4})*/)?.[0] ?? "";
          const removeCount = leadingWhitespace.length >= 4 ? 4 : 0;
          if (removeCount) view.dispatch(view.state.tr.delete(from - removeCount, from));
        } else {
          view.dispatch(view.state.tr.insertText("    "));
        }
        return true;
      },
      handlePaste: (_view, event) => {
        const { files, error } = getPastedImageFiles(event.clipboardData);
        if (error) {
          event.preventDefault();
          onImagePaste([], error);
          return true;
        }
        if (!files.length) return false;
        event.preventDefault();
        onImagePaste(files);
        return true;
      }
    },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown())
  });
  return editor;
};

window.createNotesViewer = (element, initialValue) => {
  const viewer = window.createNotesEditor(element, initialValue, () => {}, () => {});
  viewer.setEditable(false);
  return viewer;
};
