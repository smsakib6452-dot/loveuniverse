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
├── index.html              # Main entry point
├── server.js               # Production Node.js server
├── package.json            # Project metadata & scripts
├── .gitignore              # Git ignore rules
├── README.md               # This file
├── css/
│   └── style.css           # Responsive styles
└── js/
    ├── config.js           # Constants, themes, i18n
    ├── audio.js            # Web Audio engine
    ├── mosaic.js           # Canvas text & photo mosaic engine
    ├── shaders.js          # Three.js WebGL shaders
    └── app.js              # Main application & render loop
```

## 🔒 Security

The Node.js server includes:
- Path traversal protection
- Public allowlist: only `index.html`, `css/` and `js/` are served (photos, backups and server source stay private)
- Security headers (CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy)
- Request logging with response times
- Graceful shutdown on SIGTERM/SIGINT
- Uncaught exception and unhandled rejection handling

## 📱 Browser Support

- Chrome/Edge (recommended)
- Firefox
- Safari (iOS/macOS)
- Mobile browsers with WebGL support

> **Note:** Audio requires user interaction (click) to start due to browser autoplay policies.

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Three.js](https://threejs.org/) - 3D library
- [Google Fonts](https://fonts.google.com/) - Typography
- All language contributors for "I Love You" translations

---

Made with ❤️ by **Sakib's Creation**