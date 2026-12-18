const standards = [
  ["image", "JPG", "50 KB", "JPG under 50 KB"],
  ["image", "JPG", "100 KB", "JPG under 100 KB"],
  ["file-text", "PDF", "200 KB", "PDF under 200 KB"],
  ["file-text", "PDF", "1 MB", "PDF under 1 MB"],
  ["user-round", "Photo", "600 × 600 px", "JPG, 600 × 600 px"],
  ["signature", "Signature", "140 × 60 px", "JPG, 140 × 60 px"],
];
let mode = rule ? "custom" : "standard",
  standard = 0,
  customRule = rule,
  manual = false;
const customFields = ["format", "min", "max", "w", "h", "dpi"];
function requirements() {
  rule = mode === "custom" ? customRule : standards[standard][3];
  const title =
    '<div class="row"><strong>' +
    t("Upload requirements", "अपलोड की शर्तें") +
    "</strong>" +
    btn("templates()", "bookmark", t("Save", "सेव"), "subtle") +
    "</div>";
  const toggle =
    '<div class="switch" role="group" aria-label="Requirement type">' +
    ["standard", "custom"]
      .map(
        (k, i) =>
          '<button aria-pressed="' +
          (mode === k) +
          '" onclick="switchReq(\'' +
          k +
          "')\">" +
          icon(i ? "sliders-horizontal" : "layout-grid") +
          (i ? t("Custom", "कस्टम") : t("Standard", "स्टैंडर्ड")) +
          "</button>",
      )
      .join("") +
    "</div>";
  if (mode === "standard")
    return (
      title +
      toggle +
      '<div class="presets">' +
      standards
        .map(
          ([ic, title, limit, s], i) =>
            '<button aria-pressed="' +
            (standard === i) +
            '" title="' +
            s +
            '" onclick="pickStandard(' +
            i +
            ')">' +
            icon(ic) +
            "<span>" +
            (i > 3
              ? i === 4
                ? t("Photo", "फ़ोटो")
                : t("Signature", "हस्ताक्षर")
              : title) +
            "</span><small>" +
            (i < 4 ? "≤ " : "") +
            limit +
            "</small></button>",
        )
        .join("") +
      '</div><div class="row assist">' +
      btn(
        "openPaste()",
        "clipboard-paste",
        t("Paste requirements", "शर्तें पेस्ट करें"),
        "subtle",
      ) +
      btn(
        "shotClick()",
        "scan-line",
        t("Add screenshot", "स्क्रीनशॉट जोड़ें"),
        "subtle",
      ) +
      "</div>"
    );
  const v = parse(customRule);
  const labels = [
    t("Format", "फ़ॉर्मेट"),
    t("Min KB", "न्यूनतम KB"),
    t("Max KB", "अधिकतम KB"),
    t("Width (px)", "चौड़ाई (px)"),
    t("Height (px)", "ऊँचाई (px)"),
    "DPI",
  ];
  const fields = customFields
    .map((k, i) =>
      i
        ? "<label>" +
          labels[i] +
          '<input type="number" id="req-' +
          k +
          '" min="' +
          (i < 3 ? "0.01" : "1") +
          '" step="' +
          (i < 3 ? "any" : "1") +
          '" placeholder="' +
          (i < 3 ? t("No limit", "कोई सीमा नहीं") : t("Auto", "ऑटो")) +
          '" value="' +
          (v[k] || "") +
          '"></label>'
        : "<label>" +
          labels[i] +
          '<select id="req-format">' +
          ["", "JPG", "PNG", "WEBP", "PDF"]
            .map(
              (f) =>
                '<option value="' +
                f +
                '" ' +
                (v.format === f ? "selected" : "") +
                ">" +
                (f || t("Auto", "ऑटो")) +
                "</option>",
            )
            .join("") +
          "</select></label>",
    )
    .join("");
  return (
    title +
    toggle +
    '<div class="manual" oninput="manualEdit()">' +
    fields +
    '</div><div class="row assist">' +
    btn(
      "openPaste()",
      "clipboard-paste",
      t("Paste requirements", "शर्तें पेस्ट करें"),
      "subtle",
    ) +
    btn(
      "shotClick()",
      "scan-line",
      t("Add screenshot", "स्क्रीनशॉट जोड़ें"),
      "subtle",
    ) +
    '</div><textarea id="rules" aria-label="Upload requirements" placeholder="JPG, 200 × 230 px, 20–50 KB" oninput="readText(this.value)" ' +
    (customRule ? "" : "hidden") +
    ">" +
    esc(customRule) +
    "</textarea>"
  );
}
function switchReq(next) {
  mode = next;
  render();
}
function pickStandard(i) {
  manual = true;
  standard = i;
  switchReq("standard");
}
function openPaste() {
  if (mode === "standard") switchReq("custom");
  $("rules").hidden = false;
  $("rules").focus();
  $("rules").select();
}
function readText(s) {
  rule = customRule = s;
  let v = parse(s);
  for (let k of customFields) $("req-" + k).value = v[k] || "";
  statusBox.innerHTML = "";
}
function manualEdit() {
  let [format, min, max, w, h, dpi] = customFields.map(
    (k) => $("req-" + k).value,
  );
  rule = customRule = [
    format,
    w ? "width " + w + " px" : "",
    h ? "height " + h + " px" : "",
    min ? "minimum " + min + " KB" : "",
    max ? "max " + max + " KB" : "",
    dpi ? dpi + " DPI" : "",
  ]
    .filter(Boolean)
    .join(", ");
  $("rules").value = rule;
  statusBox.innerHTML = "";
}
function example(s) {
  customRule = s;
  switchReq("custom");
  openPaste();
}
function smartOptions() {
  let o = parse(rule);
  if (mode === "standard" && standard === 5) o.fit = "White padding";
  if (mode === "custom") {
    for (let k of customFields.slice(1)) {
      let el = $("req-" + k);
      if (!el.validity.valid)
        fail(
          "Check " +
            el.parentElement.textContent +
            ". Use positive values and whole pixels.",
        );
    }
    if (
      (o.min && o.max && o.min > o.max) ||
      (num("req-min") && num("req-max") && num("req-min") > num("req-max"))
    )
      fail(
        t(
          "Minimum size cannot exceed maximum size.",
          "न्यूनतम आकार अधिकतम से बड़ा नहीं हो सकता।",
        ),
      );
    if (o.format === "PDF" && (o.w || o.h || o.dpi))
      fail(
        t(
          "Clear pixel dimensions and DPI for a PDF.",
          "PDF के लिए चौड़ाई, ऊँचाई और DPI हटाएँ।",
        ),
      );
    if (o.dpi && o.format === "WEBP") fail("Select JPG or PNG to set DPI.");
  }
  if (!o.format && !o.w && !o.h && !o.dpi && !o.max && !o.min)
    fail(
      t(
        "Set a size, format or dimension first.",
        "पहले आकार, फ़ॉर्मेट या आयाम चुनें।",
      ),
    );
  return o;
}
render();
