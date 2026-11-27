# Love Universe 💖

**Love Universe** is a professional 3D romantic visualizer built with Three.js, featuring multi-language "I Love You" typography, photo mosaic, studio HD poster generation, MP4 video recording, and romantic piano music.

> Created by **Sakib's Creation**

## 🚀 Features

- **3D Particle Universe** – 10k–300k particles forming hearts, roses, galaxies, infinity symbols, and more
- **32 Languages** – "I Love You" in 32 world languages with Bengali/English UI
- **Photo Mosaic** – Build shapes and faces from up to 32 uploaded photos (non-overlapping HD atlas)
- **Studio Poster** – Export 1080×1350 HD PNG posters
- **Video Recording** – Record 720×900 HD MP4 videos directly from the browser
- **Romantic Audio** – Web Audio API piano & music-box serenade
- **Responsive Design** – Mobile-first UI with adaptive 60 FPS rendering

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, JavaScript (ES6+), Three.js (r128)
- **Backend:** Node.js (native `http` module)
- **Audio:** Web Audio API
- **Video:** MediaRecorder / WebCodecs API

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/sakib/love-universe.git
cd love-universe

# Install dependencies (none required for runtime, but good for tooling)
npm install

# Start the development server
npm start
```

Then open your browser at **http://localhost:3000/**

## 📁 Project Structure

```
love-universe/
├── index.html              # Main entry point (SRI-protected CDN scripts, lazy portrait)
├── server.js               # Production Node.js static server
├── vercel.json             # Edge security & caching headers for Vercel hosting
├── package.json            # Project metadata & scripts
├── robots.txt              # Search crawler directives
├── sitemap.xml             # Sitemap manifest
├── css/
│   └── style.css           # Responsive styles & WCAG AA focus/motion rules
├── assets/                 # Brand logo, rose reference & portrait artwork
├── js/
│   ├── config.js           # Constants, themes, i18n
│   ├── audio.js            # Web Audio engine
│   ├── mosaic.js           # Canvas text & photo mosaic engine
│   ├── shaders.js          # Three.js WebGL shaders
│   └── app.js              # Main application & render loop
└── tests/
    └── server.test.js      # Automated HTTP, security & frontend module tests
```

## 🔒 Security

The Node.js server (`server.js`) and `vercel.json` include:
- Path traversal protection and public allowlist (`index.html`, `robots.txt`, `sitemap.xml`, `css/`, `js/`, `assets/`)
- Strict CSP without `unsafe-inline` + Subresource Integrity (SRI) on external CDN libraries
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `COOP`, `Permissions-Policy`, conditional HSTS)
- Sliding-window LRU rate limiting with optional `TRUST_PROXY=1` support and in-memory gzip/brotli asset caching
- Optional response-time access logging (`ACCESS_LOG=1`), graceful shutdown (`SIGINT`/`SIGTERM`), and unhandled error guards
- Client-side upload validation (strict image MIME allowlist, 20 MB cap, and 40 MP / 12,000px dimension bounds)

## 📱 Browser Support

- Chrome/Edge (recommended)
- Firefox
- Safari (iOS/macOS)
- Mobile browsers with WebGL support

> **Note:** Audio requires user interaction (click) to start due to browser autoplay policies.

## 🧪 Testing

```bash
npm run check
npm test
```

## 📄 License

This project is licensed under the **ISC** License (see `package.json`).

## 🙏 Acknowledgments

- [Three.js](https://threejs.org/) - 3D library
- [Google Fonts](https://fonts.google.com/) - Typography
- All language contributors for "I Love You" translations

---

Made with ❤️ by **Sakib's Creation**