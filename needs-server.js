// Shows a note ONLY when index.html is opened by double-clicking it (an address starting with file://).
// Browsers refuse to load the game's scripts and fonts that way, so without this note the page would look
// like the game while nothing worked. On a web address (http:// or https://) this file does nothing.
(function () {
  if (location.protocol !== "file:") return;

  document.addEventListener("DOMContentLoaded", function () {
    // The page may be waiting for main.js (see early-language.js), which will never run here.
    document.documentElement.removeAttribute("data-language-pending");

    function paragraph(text, language, direction) {
      var element = document.createElement("p");
      element.lang = language;
      element.dir = direction;
      element.textContent = text;
      return element;
    }

    var command = document.createElement("code");
    command.textContent = "python -m http.server 8000";

    var note = document.createElement("div");
    note.className = "needs-server";
    note.setAttribute("role", "alert");
    note.append(
      paragraph(
        "اللعبة لا تعمل بفتح الملف مباشرة (دبل كليك). شغّلها من خلال سيرفر: افتح مجلد اللعبة في الطرفية واكتب الأمر التالي، ثم افتح localhost:8000 في المتصفح.",
        "ar",
        "rtl",
      ),
      command,
      paragraph(
        "The game cannot run by double-clicking index.html. Run the command above in this folder, then open localhost:8000 in your browser.",
        "en",
        "ltr",
      ),
    );
    document.body.append(note);
  });
})();
