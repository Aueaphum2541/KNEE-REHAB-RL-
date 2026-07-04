const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const port = Number(process.env.PORT || 5173);
const generatedImages = new Map([
  ["/generated-hero.png", "C:\\Users\\PC\\.codex\\generated_images\\019f2b7c-5590-77d3-9452-557201e25442\\ig_0bd991d6a2bb3b81016a489664ed648191b7821fe2652703d6.png"],
  ["/generated-clinic.png", "C:\\Users\\PC\\.codex\\generated_images\\019f2b7c-5590-77d3-9452-557201e25442\\ig_04ba3d90d87cff21016a489971503c8191a138fe841e03ddd8.png"],
  ["/generated-electronics.png", "C:\\Users\\PC\\.codex\\generated_images\\019f2b7c-5590-77d3-9452-557201e25442\\ig_04ba3d90d87cff21016a4899f0baa08191843f0c306e5abd3c.png"]
]);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml; charset=utf-8"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store"
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const requested = decodeURIComponent(url.pathname);

  if (generatedImages.has(requested)) {
    fs.readFile(generatedImages.get(requested), (error, data) => {
      if (error) {
        send(res, 404, "Generated image not found");
        return;
      }

      send(res, 200, data, "image/png");
    });
    return;
  }

  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(root, safePath);

  if (requested === "/" || requested.endsWith("/")) {
    filePath = path.join(root, "index.html");
  }

  if (!filePath.startsWith(root)) {
    send(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, "Not found");
      return;
    }

    send(res, 200, data, types[path.extname(filePath)] || "application/octet-stream");
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Knee Rehab RL+ running at http://127.0.0.1:${port}`);
  console.log("Press Ctrl+C to stop.");
});
