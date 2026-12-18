const $ = (id) => document.getElementById(id),
  icon = (n) => '<i data-lucide="' + n + '"></i>',
  paint = () => lucide.createIcons(),
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  kb = (f) => (f.size / 1024).toFixed(1) + " KB";
const groups = [
  [
    ["smart", "Smart Fix", "wand-sparkles", "स्मार्ट फ़िक्स"],
    ["check", "File checker", "file-check", "फ़ाइल जाँच"],
    ["bulk", "Bulk processing", "layers", "एक साथ बदलें"],
    ["rename", "Bulk rename", "pencil-line", "नाम बदलें"],
  ],
  [
    [
      "compress",
      "Compress image",
      "image-down",
      "फ़ोटो का आकार घटाएँ",
      "Reduce file size",
    ],
    ["resize", "Resize image", "scaling", "फ़ोटो के आयाम", "Pixels, cm or KB"],
    [
      "convert",
      "Convert image",
      "refresh-cw",
      "फ़ॉर्मेट बदलें",
      "JPG, PNG, WebP",
    ],
    ["crop", "Crop image", "crop", "फ़ोटो काटें"],
    ["passport", "Passport photo", "contact", "पासपोर्ट फ़ोटो"],
    ["dpi", "Change DPI", "scan", "DPI बदलें"],
    ["background", "Remove background", "eraser", "बैकग्राउंड हटाएँ"],
    ["heic", "HEIC to JPG", "image", "HEIC से JPG"],
  ],
  [
    ["pdf", "Compress PDF", "file-down", "PDF छोटा करें", "Reduce PDF size"],
    ["merge", "Merge PDF", "combine", "PDF जोड़ें", "Combine files"],
    ["split", "Split PDF", "split", "PDF बाँटें"],
    ["extract", "Extract pages", "files", "पेज निकालें"],
    ["rotate", "Rotate PDF", "rotate-cw", "PDF घुमाएँ"],
    ["jpgpdf", "JPG to PDF", "file-image", "फ़ोटो से PDF", "Images to PDF"],
    ["pdfjpg", "PDF to JPG", "images", "PDF से फ़ोटो", "Export pages"],
  ],
];
const all = groups.flat(),
  get = (k) => all.find((a) => a[0] === k),
  params = new URLSearchParams(location.search),
  stored = () => JSON.parse(localStorage.getItem("presets") || "[]");
let hi = localStorage.getItem("lang") === "hi",
  tool = params.get("tool") || document.body.dataset.tool || "smart",
  files = [],
  urls = [],
  rule = params.get("rules") || document.body.dataset.rule || "",
  busy = false,
  tm;
const t = (a, b) => (hi ? b : a),
  nameOf = (k) => get(k)[hi ? 3 : 1],
  statusBox = $("status"),
  modal = $("modal"),
  picker = $("picker");
function notify(s) {
  clearTimeout(tm);
  $("toast").textContent = s;
  tm = setTimeout(() => ($("toast").textContent = ""), 4000);
}
function btn(action, ic, title, cl = "") {
  return (
    '<button class="' +
    cl +
    '" onclick="' +
    action +
    '">' +
    (ic ? icon(ic) : "") +
    title +
    "</button>"
  );
}
function show(title, body) {
  modal.innerHTML =
    '<div class="heading"><h2>' +
    title +
    '</h2><button aria-label="Close" onclick="modal.close()">' +
    icon("x") +
    "</button></div>" +
    body;
  modal.showModal();
  paint();
}
modal.onclick = (e) => {
  if (e.target === modal && e.clientX < modal.getBoundingClientRect().left)
    modal.close();
};
function tile(k, mini = false) {
  const a = get(k),
    i = [
      "compress",
      "pdf",
      "resize",
      "convert",
      "merge",
      "jpgpdf",
      "pdfjpg",
      "bulk",
    ].indexOf(k),
    c = [
      ["#2276dc", "#eaf3ff"],
      ["#e84946", "#ffeded"],
      ["#864ee6", "#f1eaff"],
      ["#00896c", "#dcf7ed"],
      ["#f5721c", "#fff1df"],
    ][i < 0 ? groups.findIndex((g) => g.includes(a)) : i % 5];
  return (
    '<a class="' +
    (mini ? "" : "tool") +
    '" href="?tool=' +
    k +
    '" onclick="event.preventDefault();choose(\'' +
    k +
    '\')"><div class="icon" style="--ink:' +
    c[0] +
    ";--bg:" +
    c[1] +
    '">' +
    icon(a[2]) +
    "</div><span>" +
    nameOf(k) +
    (mini || hi
      ? ""
      : "<small>" + (a[4] || "Process multiple files") + "</small>") +
    "</span></a>"
  );
}
function catalog() {
  show(
    t("All tools", "सभी टूल"),
    groups
      .map(
        (g, i) =>
          "<h3>" +
          [
            t("Smart tools", "स्मार्ट टूल"),
            t("Image tools", "फ़ोटो टूल"),
            t("PDF tools", "PDF टूल"),
          ][i] +
          '</h3><div class="tools">' +
          g.map((a) => tile(a[0], true)).join("") +
          "</div>",
      )
      .join("") +
      '<br><div class="flex">' +
      btn("templates()", "bookmark", "My templates") +
      btn("pricing()", "crown", "Pricing") +
      btn("info()", "info", "Help") +
      "</div>",
  );
}
function info() {
  show(
    "Privacy & help",
    '<h3>Where are my files?</h3><p>Processing runs in this browser. Download your results before leaving. Templates and language are saved in this browser only. Shared links contain the rules you enter, never your files. Avoid personal details in rules.</p><h3>What can Smart Fix read?</h3><p>Use JPG, PNG or WebP, a size in KB or MB, and optional dimensions like 600 × 800 px. A single size is treated as a maximum. 1 KB = 1,024 bytes. Check the detected rules after scanning. For complex instructions use the manual tools.</p><h3>Will a website accept my file?</h3><p>Checks cover the selected technical limits. Websites may also review content, identity or photo composition. Keep your originals. PDF compression converts pages to images and removes selectable text, forms and links.</p><a href="/licenses.txt">Open source notices</a>',
  );
}
function templates() {
  show(
    "My templates",
    "<p>Save upload requirements on this device or copy a reusable link.</p>" +
      stored()
        .map(
          (s, i) =>
            '<div class="entry"><span>' +
            esc(s) +
            "</span>" +
            btn("use(" + i + ")", "", "Use") +
            btn("removePreset(" + i + ")", "trash-2", "Delete") +
            "</div>",
        )
        .join("") +
      '<textarea class="box" id="preset" placeholder="JPG, 400 × 500 px, under 100 KB">' +
      esc($("rules")?.value || rule) +
      '</textarea><br><div class="flex">' +
      btn("savePreset()", "bookmark", "Save template", "dark") +
      btn("share()", "link", "Copy link", "outline") +
      "</div>",
  );
}
function use(i) {
  customRule = stored()[i];
  mode = "custom";
  choose("smart");
}
function removePreset(i) {
  localStorage.setItem(
    "presets",
    JSON.stringify(stored().filter((_, j) => i !== j)),
  );
  templates();
}
function savePreset() {
  let s = $("preset").value.trim();
  if (!s) return $("preset").focus();
  if (!profile?.active && !stored().includes(s) && stored().length >= 2) {
    pricing();
    return;
  }
  localStorage.setItem(
    "presets",
    JSON.stringify([...new Set([s, ...stored()])]),
  );
  use(0);
  notify("Saved to My templates");
}
async function share() {
  let s = $("preset").value.trim();
  if (!s) return $("preset").focus();
  let link = location.origin + "/?rules=" + encodeURIComponent(s);
  try {
    await navigator.clipboard.writeText(link);
    modal.close();
    notify("Requirements link copied");
  } catch {
    show("Copy this link", "<textarea readonly>" + esc(link) + "</textarea>");
  }
}
function language() {
  hi = !hi;
  localStorage.setItem("lang", hi ? "hi" : "en");
  render();
}
function choose(k) {
  if (busy) return;
  modal.close();
  tool = k;
  history.pushState({}, "", location.pathname + "?tool=" + k);
  render();
  $("studio").scrollIntoView({ block: "nearest" });
}
onpopstate = () => {
  let p = new URLSearchParams(location.search);
  tool = p.get("tool") || document.body.dataset.tool || "smart";
  if (p.has("rules")) {
    mode = "custom";
    customRule = p.get("rules");
  }
  render();
};
function input(id, label, placeholder = "", value = "", type = "number") {
  return (
    "<label>" +
    label +
    '<input type="' +
    type +
    '" id="' +
    id +
    '" placeholder="' +
    placeholder +
    '" value="' +
    value +
    '" ' +
    (type === "number" ? 'min="0" step="any"' : "") +
    "></label>"
  );
}
function select(id, label, opts) {
  return (
    "<label>" +
    label +
    '<select id="' +
    id +
    '">' +
    opts.map((s) => "<option>" + s + "</option>").join("") +
    "</select></label>"
  );
}
function render() {
  if (!get(tool)) tool = "smart";
  if (document.body.dataset.tool) {
    let orig = document.querySelector("h1");
    if (!orig.dataset.initial) orig.dataset.initial = orig.innerHTML;
    orig.innerHTML =
      tool === document.body.dataset.tool
        ? orig.dataset.initial
        : esc(nameOf(tool));
  }
  let g = groups.findIndex((x) => x.includes(get(tool))),
    k = tool;
  document.documentElement.lang = hi ? "hi" : "en";
  $("lang").innerHTML = icon("globe") + (hi ? "हिंदी" : "EN");
  $("sub").textContent = t(
    "Resize, compress and convert images and PDFs to meet any upload requirement.",
    "अपलोड की शर्तों के अनुसार फ़ोटो और PDF का आकार और फ़ॉर्मेट बदलें।",
  );
  $("tabs").innerHTML =
    [
      ["smart", "wand-sparkles", nameOf("smart")],
      ["resize", "image", t("Image", "फ़ोटो")],
      ["pdf", "file-text", "PDF"],
      ["bulk", "layers", t("Bulk", "बैच")],
    ]
      .map(([id, ic, l], i) =>
        btn(
          "choose('" + id + "')",
          ic,
          l,
          i === (g || (["bulk", "rename"].includes(k) ? 3 : 0)) ? "on" : "",
        ),
      )
      .join("") + btn("templates()", "bookmark", t("Templates", "टेम्पलेट"));
  $("cards").innerHTML = [
    "compress",
    "pdf",
    "resize",
    "convert",
    "merge",
    "jpgpdf",
    "pdfjpg",
    "bulk",
  ]
    .map((k) => tile(k))
    .join("");
  let smart = k === "smart" || k === "bulk",
    dims = ["resize", "crop", "passport"].includes(k),
    pdf = g === 2,
    pass = k === "passport",
    val = t("Optional", "वैकल्पिक");
  let html = smart
    ? requirements()
    : '<div class="row"><strong>' +
      nameOf(k) +
      "</strong>" +
      btn("catalog()", "layout-grid", t("Change tool", "टूल बदलें"), "subtle") +
      '</div><div class="fields">' +
      (dims
        ? input("w", "Width", "Auto", pass ? 35 : "") +
          input("h", "Height", "Auto", pass ? 45 : "") +
          select(
            "unit",
            "Unit",
            pass ? ["mm", "px", "cm"] : ["px", "cm", "mm"],
          ) +
          select("fit", "Fit", [
            "Center crop",
            "White padding",
            "Stretch",
            "Top crop",
            "Bottom crop",
            "Left crop",
            "Right crop",
          ])
        : "") +
      (!pdf && k !== "rename" && k !== "background" && k !== "heic"
        ? select(
            "format",
            "Format",
            k === "check"
              ? ["Any", "JPG", "PNG", "WebP", "PDF"]
              : k === "dpi" || pass
                ? ["JPG", "PNG"]
                : ["JPG", "PNG", "WebP"],
          )
        : "") +
      (dims || k === "dpi" ? input("dpi", "DPI", "300", 300) : "") +
      (["resize", "compress", "pdf", "check", "passport", "convert"].includes(k)
        ? input(
            "max",
            "Max KB",
            val,
            k === "compress" ? 100 : k === "pdf" ? 500 : "",
          )
        : "") +
      (k === "check"
        ? input("w", "Width (px)", val) + input("h", "Height (px)", val)
        : "") +
      (k === "rename"
        ? input("prefix", "Filename prefix", "", "file", "text") +
          input("start", "Start at", "1", 1)
        : "") +
      (k === "rotate"
        ? select("angle", "Clockwise", ["90", "180", "270"])
        : "") +
      (["extract", "pdfjpg", "split"].includes(k)
        ? input("pages", "Pages", "All or 1,3-5", "", "text")
        : "") +
      (k === "background" ? input("tol", "Tolerance (0–440)", "45", 45) : "") +
      '</div><p class="hint">' +
      ({
        background:
          "Removes a solid background matching the top-left corner. Best for plain backdrops.",
        merge: "Add PDFs in order. Use the controls to reorder.",
        split: "Downloads selected pages as separate PDFs.",
        extract: "Creates one PDF with your selected pages.",
        pdf: "Image-based compression removes searchable text, links and forms. Keep your original.",
        dpi: "Sets print resolution in a JPG or PNG without changing pixel dimensions.",
        jpgpdf: "Each image becomes one page, in the order shown.",
        crop: "Enter both dimensions and select where to crop.",
        passport: "Confirm the photo size and framing your application needs.",
        check: "Check file type, dimensions and size against your limits.",
      }[k] || "") +
      "</p>";
  $("panel").innerHTML =
    html +
    btn(
      "run()",
      smart ? "sparkles" : "settings-2",
      smart
        ? k === "bulk"
          ? t("Fix my files", "फ़ाइलें ठीक करें")
          : t("Fix my file", "फ़ाइल ठीक करें")
        : nameOf(k),
      "cta",
    );
  if (tool === document.body.dataset.tool) {
    for (const key of ["max", "unit", "dpi", "w", "h", "format", "fit"])
      if ($(key) && document.body.dataset[key])
        $(key).value = document.body.dataset[key];
  }
  syncFormat();
  statusBox.innerHTML = "";
  drawFiles();
  warning();
  paint();
}

function shotClick() {
  $("shot").click();
}
function drawFiles() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  $("filelist").innerHTML =
    (!files.length
      ? '<img class="art" src="files.svg" alt=""><h3>' +
        t("Drop your files here", "फ़ाइलें यहाँ छोड़ें") +
        "</h3>"
      : '<div class="scroll">' +
        files
          .map((f, i) => {
            let u = URL.createObjectURL(f);
            urls.push(u);
            return (
              '<div class="entry">' +
              (f.type.startsWith("image/") && !/hei[cf]$/i.test(f.name)
                ? '<img alt="" src="' + u + '">'
                : icon("file")) +
              "<span>" +
              esc(f.name) +
              "<br><small>" +
              kb(f) +
              "</small></span>" +
              (i ? btn("move(" + i + ")", "chevron-up", "Up") : "") +
              btn("removeFile(" + i + ")", "x", "") +
              "</div>"
            );
          })
          .join("") +
        "</div>") +
    btn(
      "picker.click()",
      "upload",
      files.length
        ? t("Add files", "फ़ाइलें जोड़ें")
        : t("Choose files", "फ़ाइलें चुनें"),
      "dark",
    ) +
    (files.length
      ? btn("clearAll()", "", "Clear all", 'subtle" style="margin:auto')
      : "<small>JPG, PNG, WebP, HEIC & PDF</small>");
  paint();
}
function change() {
  statusBox.innerHTML = "";
  drawFiles();
  warning();
}
function warning() {
  $("notice")?.remove();
  if (
    files.some(
      (is) => is.type === "application/pdf" || /\.pdf$/i.test(is.name),
    ) &&
    ["smart", "bulk"].includes(tool)
  )
    $("panel")
      .querySelector(".cta")
      .insertAdjacentHTML(
        "beforebegin",
        '<p class="warn" id="notice">PDF compression flattens text, links and forms. Keep the original.</p>',
      );
}
function move(i) {
  [files[i], files[i - 1]] = [files[i - 1], files[i]];
  change();
}
function removeFile(i) {
  files.splice(i, 1);
  change();
}
function clearAll() {
  files = [];
  manual = false;
  change();
}
function add(fs) {
  if (busy) return;
  let empty = !files.length;
  files.push(...Array.from(fs));
  picker.value = "";
  if (
    empty &&
    !manual &&
    mode === "standard" &&
    ["smart", "bulk"].includes(tool)
  ) {
    standard = files.length && files.every(isPDF) ? 2 : 0;
    render();
  } else change();
}
picker.onchange = () => add(picker.files);
const drop = $("drop");
drop.onclick = (e) => {
  if (!e.target.closest("button,input,.entry")) picker.click();
};
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add("over");
};
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  add(e.dataTransfer.files);
};
document.onpaste = (e) => {
  if (!modal.open && e.clipboardData.files.length) add(e.clipboardData.files);
};

function syncFormat() {
  let fmt = $("format"),
    dpi = $("dpi");
  if (!dpi || !fmt) return;
  let web = Array.from(fmt.options).find((x) => x.value === "WebP");
  if (web) {
    web.disabled = $("unit") && $("unit").value !== "px";
    if (web.disabled && fmt.value === "WebP") fmt.value = "JPG";
    dpi.parentElement.style.display = fmt.value === "WebP" ? "none" : "";
  }
}
$("panel").addEventListener("input", () => {
  syncFormat();
  statusBox.innerHTML = "";
});
