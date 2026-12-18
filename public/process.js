const val = (id) => $(id)?.value || "",
  num = (id) => Number(val(id)),
  fail = (m) => {
    throw Error(m);
  },
  loaded = {};
function load(src) {
  return (loaded[src] ??= new Promise((yes, no) => {
    let s = document.createElement("script");
    s.onload = yes;
    s.onerror = () => no(Error("Could not load " + src));
    s.src = src;
    document.head.append(s);
  }));
}
$("shot").onchange = async (e) => {
  let f = e.target.files[0];
  if (!f || busy) return;
  e.target.value = "";
  lock(true);
  let w;
  try {
    statusBox.textContent = "Reading screenshot on your device…";
    await load("tesseract.min.js");
    let root = location.origin + "/";
    w = await Tesseract.createWorker(["eng", "hin"], 1, {
      workerPath: root + "worker.min.js",
      corePath: root + "tesseract-core-lstm.wasm.js",
      langPath: root.slice(0, -1),
      workerBlobURL: false,
      logger: (m) => {
        statusBox.textContent =
          m.status + " " + Math.round(m.progress * 100) + "%";
      },
    });
    let s = (
      await w.recognize(new Uint8Array(await f.arrayBuffer()))
    ).data.text.trim();
    if (!s) fail("No text detected. Try a clearer screenshot.");
    example(s);
    statusBox.textContent =
      "Review the text and remove extra instructions before processing.";
  } catch (err) {
    statusBox.textContent =
      "Could not read screenshot. Paste the requirements instead. " +
      (err.message || String(err));
  } finally {
    w?.terminate();
    lock(false);
  }
};
function parse(src) {
  let s = src
    .toLowerCase()
    .replace(/किलोबाइट|केबी/g, "kb")
    .replace(/एमबी/g, "mb")
    .replace(/से कम|तक/g, "max")
    .replace(/से/g, "to")
    .replace(/पिक्सेल/g, "px")
    .replace(/चौड़ाई/g, "width")
    .replace(/ऊंचाई|ऊँचाई/g, "height");
  let d = s.match(
      /(\d+(?:\.\d+)?)\s*(px|pixels?|cm|mm)?\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(px|pixels?|cm|mm)?/,
    ),
    dpi = +(s.match(/(\d+)\s*dpi/)?.[1] || 0),
    u = d?.[4] || d?.[2],
    m = u === "cm" ? (dpi || 300) / 2.54 : u === "mm" ? (dpi || 300) / 25.4 : 1;
  let w = Math.round((d?.[1] || s.match(/width\D{0,10}(\d+)/)?.[1] || 0) * m),
    h = Math.round((d?.[3] || s.match(/height\D{0,10}(\d+)/)?.[1] || 0) * m);
  let sizes = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(kb|mb|kib|mib)\b/g)].map(
      (a) => +a[1] * (a[2][0] === "m" ? 1024 : 1),
    ),
    range = s.match(
      /(\d+(?:\.\d+)?)\s*(?:-|–|to|and)\s*\d+(?:\.\d+)?\s*(kb|mb)/,
    );
  if (range) sizes.push(+range[1] * (range[2] === "mb" ? 1024 : 1));
  let format = (s.match(/\b(jpe?g|png|webp|pdf)\b/)?.[1] || "")
    .toUpperCase()
    .replace("JPEG", "JPG");
  let min =
      sizes.length > 1
        ? Math.min(...sizes)
        : /minimum|at least|above|न्यूनतम/.test(s)
          ? sizes[0]
          : 0,
    max = sizes.length && (!min || sizes.length > 1) ? Math.max(...sizes) : 0;
  let explicit = s.match(/minimum ([0-9.]+) kb, max ([0-9.]+) kb/);
  if (explicit) {
    min = +explicit[1];
    max = +explicit[2];
  }
  return { format, w, h, dpi, max, min, fit: "Center crop" };
}
function options() {
  if (["smart", "bulk"].includes(tool)) return smartOptions();
  let dpi = num("dpi"),
    u = val("unit"),
    m = u === "cm" ? (dpi || 300) / 2.54 : u === "mm" ? (dpi || 300) / 25.4 : 1;
  return {
    format: val("format").toUpperCase().replace("ANY", ""),
    w: Math.round(num("w") * m),
    h: Math.round(num("h") * m),
    fit: val("fit"),
    max: num("max"),
    dpi: val("format") === "WebP" ? 0 : dpi,
    min: 0,
  };
}
function check(o, f, fmt, w, h) {
  let errors = [];
  if (o.max && f.size > o.max * 1024) errors.push("above " + o.max + " KB");
  if (o.min && f.size < o.min * 1024) errors.push("below " + o.min + " KB");
  if (o.format && fmt !== o.format) errors.push("expected " + o.format);
  if ((o.w && w !== o.w) || (o.h && h !== o.h))
    errors.push("dimensions differ");
  return errors;
}
function canvas(w, h) {
  if (!(w > 0 && h > 0) || w * h > 32000000 || w > 16000 || h > 16000)
    fail("Choose smaller dimensions (up to 32 megapixels).");
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
async function imageOf(f) {
  if (/\.hei[cf]$/i.test(f.name)) {
    await load("heic2any.min.js");
    f = await heic2any({ blob: f, toType: "image/png" });
  }
  try {
    return await createImageBitmap(f);
  } catch {
    fail("Cannot open image. Choose a supported, undamaged file.");
  }
}
function draw(im, w, h, fit, white) {
  let c = canvas(w, h),
    ctx = c.getContext("2d", { willReadFrequently: tool === "background" });
  if (white || fit === "White padding") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
  }
  let scale = (fit === "White padding" ? Math.min : Math.max)(
      w / im.width,
      h / im.height,
    ),
    a = im.width * scale,
    b = im.height * scale;
  if (fit === "Stretch") {
    a = w;
    b = h;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    im,
    fit === "Left crop" ? 0 : fit === "Right crop" ? w - a : (w - a) / 2,
    fit === "Top crop" ? 0 : fit === "Bottom crop" ? h - b : (h - b) / 2,
    a,
    b,
  );
  if (tool === "background") {
    let z = ctx.getImageData(0, 0, w, h),
      p = z.data,
      tol = num("tol");
    for (let i = 0; i < p.length; i += 4)
      if (Math.hypot(p[i] - p[0], p[i + 1] - p[1], p[i + 2] - p[2]) <= tol)
        p[i + 3] = 0;
    ctx.putImageData(z, 0, 0);
  }
  return c;
}
const mime = { JPG: "image/jpeg", PNG: "image/png", WEBP: "image/webp" };
function encode(c, fmt, q) {
  return new Promise((yes, no) =>
    c.toBlob(
      (b) =>
        b && b.type === mime[fmt]
          ? yes(b)
          : no(Error("Encoding unavailable. Try JPG.")),
      mime[fmt],
      q,
    ),
  );
}
async function density(blob, dpi) {
  if (!dpi) return blob;
  if (dpi < 1 || dpi > 65535) fail("Enter DPI between 1 and 65535.");
  let p = new Uint8Array(await blob.arrayBuffer()),
    v = new DataView(p.buffer);
  if (blob.type === "image/jpeg" && v.getUint32(6) === 0x4a464946) {
    p[13] = 1;
    v.setUint16(14, dpi);
    v.setUint16(16, dpi);
    return new Blob([p], { type: blob.type });
  }
  if (blob.type === "image/png") {
    let a = new Uint8Array(21),
      d = new DataView(a.buffer);
    d.setUint32(0, 9);
    d.setUint32(4, 0x70485973);
    d.setUint32(8, Math.round(dpi / 0.0254));
    d.setUint32(12, d.getUint32(8));
    a[16] = 1;
    let crc = -1;
    for (let b of a.slice(4, 17)) {
      crc ^= b;
      for (let j = 0; j < 8; j++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    d.setUint32(17, ~crc);
    let parts = [p.slice(0, 33), a];
    for (let i = 33; i < p.length; ) {
      let next = i + v.getUint32(i) + 12;
      if (v.getUint32(i + 4) !== 0x70485973) parts.push(p.slice(i, next));
      i = next;
    }
    return new Blob(parts, { type: blob.type });
  }
  fail("DPI metadata requires JPG or PNG.");
}
async function photo(f, o) {
  let im = await imageOf(f),
    w = o.w || Math.round(im.width * (o.h ? o.h / im.height : 1)),
    h = o.h || Math.round(im.height * (o.w ? o.w / im.width : 1)),
    fmt =
      tool === "background"
        ? "PNG"
        : o.format || (!o.max && f.type === "image/png" ? "PNG" : "JPG");
  try {
    if (tool === "check") {
      let bytes = new Uint8Array(await f.slice(0, 24).arrayBuffer()),
        sig = String.fromCharCode(...bytes);
      let actual =
        bytes[0] === 255 && bytes[1] === 216
          ? "JPG"
          : sig.slice(1, 4) === "PNG"
            ? "PNG"
            : sig.slice(8, 12) === "WEBP"
              ? "WEBP"
              : sig.startsWith("GIF")
                ? "GIF"
                : sig.slice(4, 8) === "ftyp"
                  ? sig.slice(8, 12).toUpperCase()
                  : "Other image";
      return output(f, f.name, actual, im.width, im.height, o, true);
    }
    if (fmt === "PDF") {
      im.close();
      return await imagesPDF([f], o);
    }
    if (
      (tool === "compress" || tool === "smart" || tool === "bulk") &&
      fmt === "JPG" &&
      f.type === "image/jpeg" &&
      !o.w &&
      !o.h &&
      !o.dpi &&
      !o.min &&
      o.max &&
      f.size <= o.max * 1024
    ) {
      let h = new Uint8Array(await f.slice(0, 3).arrayBuffer());
      if (h[0] === 255 && h[1] === 216 && h[2] === 255)
        return output(f, base(f) + "-original.jpg", fmt, w, im.height, o);
    }
    let b;
    for (let pass = 0; pass < 7; pass++) {
      let c = draw(im, w, h, o.fit, fmt === "JPG"),
        lo = 0.04,
        hi = 1;
      b = await encode(c, fmt, 1);
      if (o.max && b.size > o.max * 1024 && fmt !== "PNG") {
        for (let j = 0; j < 9; j++) {
          let q = (lo + hi) / 2,
            p = await encode(c, fmt, q);
          if (p.size <= 1024 * o.max) {
            lo = q;
            b = p;
          } else {
            hi = q;
            if (p.size < b.size) b = p;
          }
        }
      }
      c.width = 1;
      if (!o.max || b.size <= o.max * 1024 || o.w || o.h || pass === 6) break;
      let scale = Math.min(0.88, Math.sqrt((o.max * 1024) / b.size) * 0.95);
      w = Math.max(1, Math.floor(w * scale));
      h = Math.max(1, Math.floor(h * scale));
    }
    if (
      tool === "compress" &&
      fmt === "PNG" &&
      f.type === "image/png" &&
      b.size >= f.size &&
      (!o.max || f.size <= o.max * 1024)
    )
      return output(f, base(f) + "-original.png", fmt, im.width, im.height, o);
    b = await density(b, o.dpi);
    if (fmt === "JPG" && o.min && o.min * 1024 > b.size) {
      let left = Math.ceil(o.min * 1024) - b.size;
      if (left > 10 * 1024 * 1024)
        fail("Choose a minimum no more than 10 MB above the encoded size.");
      let header = new DataView(await b.slice(0, 20).arrayBuffer());
      let pos = header.getUint16(2) === 0xffe0 ? 4 + header.getUint16(4) : 2;
      let chunks = [b.slice(0, pos)];
      while (left > 0) {
        let length = Math.max(4, Math.min(left, 65537));
        if (left > length && left - length < 4) length -= 4;
        let block = new Uint8Array(length);
        block.set([255, 254, (length - 2) >> 8, (length - 2) & 255]);
        chunks.push(block);
        left -= length;
      }
      chunks.push(b.slice(pos));
      b = new Blob(chunks, { type: "image/jpeg" });
      o = { ...o, extra: true };
    }
    output(b, base(f) + "-fixed." + fmt.toLowerCase(), fmt, w, h, o);
  } finally {
    im.close();
  }
}
const base = (f) =>
    f.name.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "-"),
  isPDF = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
let outs = [],
  links = [];
function output(b, n, fmt, w, h, o = {}, verify = false) {
  let errors = check(o, b, fmt, w, h),
    url = URL.createObjectURL(b);
  links.push(url);
  let suffix = 1,
    original = n;
  while (outs.some((a) => a.n === n)) n = suffix++ + "-" + original;
  if (!verify) outs.push({ b, n });
  let text = [
    fmt,
    w ? w + " × " + h + " px" : "",
    o.dpi ? o.dpi + " DPI" : "",
    o.extra ? "JPEG comments added to meet minimum size" : "",
    kb(b),
    b.size + " bytes",
  ]
    .filter(Boolean)
    .join(" · ");
  $("results").insertAdjacentHTML(
    "beforeend",
    '<div class="entry result">' +
      (mime[fmt]
        ? '<a href="' +
          url +
          '" target="_blank"><img src="' +
          url +
          '" alt="Preview"></a>'
        : icon("file")) +
      "<span>" +
      esc(n) +
      "<br><small>" +
      esc(text) +
      '</small><br><strong class="' +
      (errors.length ? "error" : "good") +
      '">' +
      (errors.length
        ? "Check file · " + errors.join(", ")
        : verify
          ? "Checks passed"
          : "Ready") +
      "</strong></span>" +
      (verify
        ? ""
        : '<a class="download" href="' +
          url +
          '" download="' +
          esc(n) +
          '">' +
          (errors.length ? "Download closest" : "Download") +
          "</a>") +
      "</div>",
  );
  paint();
}
function lock(v) {
  busy = v;
  document.querySelector("main").inert = v;
  document.querySelector("header").inert = v;
}
async function zip() {
  try {
    await load("index.js");
    let data = Object.create(null);
    for (let { b, n } of outs) data[n] = new Uint8Array(await b.arrayBuffer());
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([fflate.zipSync(data, { level: 0 })], {
        type: "application/zip",
      }),
    );
    links.push(a.href);
    a.download = "FileEase.zip";
    a.click();
  } catch (e) {
    notify(e.message);
  }
}
