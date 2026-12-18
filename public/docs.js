async function pdfLib() {
  await load("pdf-lib.min.js");
  return PDFLib.PDFDocument;
}
async function savePDF(doc) {
  return new Blob([await doc.save()], { type: "application/pdf" });
}
async function addJpg(doc, blob, w, h) {
  let jpg = await doc.embedJpg(await blob.arrayBuffer());
  doc.addPage([w, h]).drawImage(jpg, { width: w, height: h });
}
async function imagesPDF(fs, o) {
  let doc = await (await pdfLib()).create();
  for (let f of fs) {
    let im = await imageOf(f),
      w = o.w || im.width,
      h = o.h || im.height;
    let c = draw(im, w, h, "Center crop", true);
    await addJpg(doc, await encode(c, "JPG", 0.93), w * 0.75, h * 0.75);
    im.close();
    c.width = 1;
  }
  let b = await savePDF(doc);
  if (o.max && b.size > o.max * 1024)
    return raster(b, { ...o, w: 0, h: 0 }, base(fs[0]));
  output(b, base(fs[0]) + ".pdf", "PDF", 0, 0, { ...o, w: 0, h: 0 });
}
function pages(count) {
  let s = val("pages").trim();
  if (!s) return Array.from({ length: count }, (_, i) => i);
  let p = [];
  for (let r of s.split(",")) {
    let m = r.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/),
      a = +m?.[1],
      b = m?.[2] === undefined ? a : +m[2];
    if (!a || a > b || b > count)
      fail("Use page numbers from 1 to " + count + ", e.g. 1,3-5");
    for (let i = a; i <= b; i++) p.push(i - 1);
  }
  return [...new Set(p)];
}
async function raster(f, o, title) {
  let lib = await import("./pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  let src = await lib.getDocument({
      data: new Uint8Array(await f.arrayBuffer()),
      isEvalSupported: false,
      standardFontDataUrl: location.origin + "/standard_fonts/",
    }).promise,
    fmt = tool === "pdfjpg" ? "JPG" : o.format || "PDF",
    best = f;
  try {
    for (let j = 0; j < 5; j++) {
      let doc = await (await pdfLib()).create();
      for (let i of pages(src.numPages)) {
        $("progress").textContent =
          "Processing page " +
          (i + 1) +
          " of " +
          src.numPages +
          " · pass " +
          (j + 1);
        let p = await src.getPage(i + 1),
          v = p.getViewport({ scale: 1 }),
          view = p.getViewport({
            scale: Math.min(
              [1.7, 1.3, 1, 0.72, 0.5][j],
              3200 / Math.max(v.width, v.height),
            ),
          }),
          c = canvas(Math.ceil(view.width), Math.ceil(view.height));
        await p.render({ canvasContext: c.getContext("2d"), viewport: view })
          .promise;
        if (fmt !== "PDF") {
          let b = await encode(c, "PNG", 1);
          await photo(
            new File([b], title + "-page-" + (i + 1) + ".png", {
              type: "image/png",
            }),
            { ...o, format: fmt },
          );
        } else
          await addJpg(
            doc,
            await encode(c, "JPG", [0.83, 0.72, 0.6, 0.49, 0.36][j]),
            v.width,
            v.height,
          );
        c.width = 1;
        p.cleanup();
      }
      if (fmt !== "PDF") return;
      let b = await savePDF(doc);
      if (b.size < best.size) best = b;
      if (!o.max || best.size <= o.max * 1024) break;
    }
    output(
      best,
      title + (best === f ? "-original" : "-compressed") + ".pdf",
      "PDF",
      0,
      0,
      o,
    );
  } finally {
    await src.destroy();
  }
}
async function documentTask(fs, o) {
  let D = await pdfLib(),
    doc = await D.create();
  for (let f of fs) {
    if (!isPDF(f)) fail("Choose PDF files for this tool.");
    let src = await D.load(new Uint8Array(await f.arrayBuffer())),
      list = pages(src.getPageCount());
    if (tool === "check") {
      output(f, f.name, "PDF", 0, 0, o, true);
      return;
    }
    if (tool === "split") {
      for (let i of list) {
        let part = await D.create();
        part.addPage((await part.copyPages(src, [i]))[0]);
        output(await savePDF(part), base(f) + "-" + (i + 1) + ".pdf", "PDF");
      }
      return;
    }
    for (let p of await doc.copyPages(src, list)) {
      if (tool === "rotate")
        p.setRotation(
          PDFLib.degrees((p.getRotation().angle + num("angle")) % 360),
        );
      doc.addPage(p);
    }
  }
  output(await savePDF(doc), base(fs[0]) + "-" + tool + ".pdf", "PDF");
}
async function run() {
  if (busy) return;
  if (!files.length) {
    notify(t("Choose your files first.", "पहले फ़ाइल चुनें।"));
    picker.click();
    return;
  }
  let o;
  try {
    for (let el of document.querySelectorAll(
      "#panel .fields input[type=number]",
    )) {
      if (
        !el.validity.valid ||
        (el.value !== "" &&
          el.id !== "tol" &&
          el.id !== "start" &&
          +el.value <= 0)
      )
        fail(
          "Enter a valid positive value for " +
            el.parentElement.textContent +
            ".",
        );
    }
    if (val("tol") && num("tol") > 440)
      fail("Choose a tolerance between 0 and 440.");
    if (val("dpi") && !Number.isInteger(num("dpi")))
      fail("Enter DPI as a whole number.");
    if (val("start") && !Number.isInteger(num("start")))
      fail("Enter a whole starting number.");
    if (
      (val("unit") === "px" || tool === "check") &&
      (!Number.isInteger(num("w")) || !Number.isInteger(num("h")))
    )
      fail("Use whole pixels for width and height.");
    if (val("unit") && val("unit") !== "px" && !num("dpi"))
      fail("Enter the print DPI.");
    o = options();
    if (
      Object.values(o).some(
        (x) => typeof x === "number" && (!Number.isFinite(x) || x < 0),
      )
    )
      fail("Use positive values.");
    if (["crop", "passport"].includes(tool) && (!o.w || !o.h))
      fail("Enter width and height.");
    if (tool === "dpi" && !o.dpi) fail("Enter the target DPI.");
    if (tool === "merge" && files.length < 2) fail("Select two or more PDFs.");
  } catch (e) {
    statusBox.textContent = e.message;
    return;
  }
  lock(true);
  try {
    if (!(await allowedRun())) {
      lock(false);
      return;
    }
  } catch (e) {
    lock(false);
    statusBox.textContent = e.message;
    return;
  }
  links.forEach((u) => URL.revokeObjectURL(u));
  links = [];
  outs = [];
  statusBox.innerHTML =
    '<div id="progress">Processing…</div><div id="results"></div><div id="finish"></div>';
  try {
    if (tool === "merge") await documentTask(files, o);
    else if (tool === "jpgpdf") await imagesPDF(files, o);
    else
      for (let [i, f] of files.entries()) {
        $("progress").textContent =
          "Working on " + (i + 1) + " of " + files.length;
        try {
          if (tool === "rename") {
            let n =
              (val("prefix").replace(/[^a-z0-9_ -]/gi, "") || "file") +
              "-" +
              String(num("start") + i).padStart(3, "0") +
              (f.name.match(/\.[a-z0-9]+$/i)?.[0] || "");
            output(f, n, "File");
          } else if (
            ["rotate", "split", "extract"].includes(tool) ||
            (tool === "check" && isPDF(f))
          )
            await documentTask([f], o);
          else if (
            isPDF(f) &&
            ["pdfjpg", "pdf", "smart", "bulk"].includes(tool)
          ) {
            if ((o.w || o.h || o.dpi) && (!o.format || o.format === "PDF"))
              fail("Select JPG or PNG to resize PDF pages as images.");
            if (
              tool !== "pdfjpg" &&
              (!o.format || o.format === "PDF") &&
              ((o.max && f.size <= o.max * 1024) || (!o.max && tool !== "pdf"))
            ) {
              let D = await pdfLib();
              try {
                let source = await D.load(
                  new Uint8Array(await f.arrayBuffer()),
                  { throwOnInvalidObject: true },
                );
                if (!source.getPageCount()) fail("No pages");
              } catch {
                fail("Cannot open this PDF. Use an undamaged, unlocked PDF.");
              }
              output(f, f.name, "PDF", 0, 0, o);
            } else await raster(f, o, base(f));
          } else if (tool === "pdf" || tool === "pdfjpg")
            fail("Select a PDF file.");
          else await photo(f, o);
        } catch (e) {
          $("results").insertAdjacentHTML(
            "beforeend",
            '<p class="error">' +
              esc(f.name) +
              " · " +
              esc(e.message || String(e)) +
              "</p>",
          );
        }
      }
    $("progress").textContent = ["smart", "bulk"].includes(tool)
      ? "Detected rules · " +
        [
          o.format,
          o.w ? o.w + " px wide" : "",
          o.h ? o.h + " px high" : "",
          o.dpi ? o.dpi + " DPI" : "",
          o.min ? "min " + o.min + " KB" : "",
          o.max ? "max " + o.max + " KB" : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
    if (outs.length > 1)
      $("finish").innerHTML = btn(
        "zip()",
        "archive",
        "Download all as ZIP",
        "dark",
      );
    paint();
  } catch (e) {
    $("progress").textContent = e.message || "Unable to process these files.";
  } finally {
    lock(false);
    statusBox.scrollIntoView({ block: "nearest" });
  }
}
