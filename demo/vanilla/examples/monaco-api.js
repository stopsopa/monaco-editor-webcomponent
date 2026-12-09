const el = document.getElementById("diff");
const inline = document.getElementById("inline");
const position = document.getElementById("position");

// Waits for Monaco and for the editor. From here on it is the API of Monaco itself:
//   editor              the diff editor (monaco.editor.IStandaloneDiffEditor)
//   original, modified  its two text models
//   monaco              the namespace: monaco.editor, monaco.languages, monaco.KeyCode ...
const { editor, original, modified, monaco } = await el.whenReady();

// an option of the diff editor
function apply() {
  editor.updateOptions({ renderSideBySide: !inline.checked });
}

inline.addEventListener("change", apply);

apply();

// navigation
document.getElementById("next").addEventListener("click", () => editor.goToDiff("next"));
document.getElementById("previous").addEventListener("click", () => editor.goToDiff("previous"));

// an event of the editor of the right side
editor.getModifiedEditor().onDidChangeCursorPosition((event) => {
  const { lineNumber, column } = event.position;

  position.textContent = `line ${lineNumber} of ${modified.getLineCount()}, column ${column}`;
});
