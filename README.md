# FitScore – AI Resume Analyzer

Get AI-powered feedback on your resume.

**Live demo:** https://fitscore-g6ax.onrender.com/

Upload a resume and a job description, and get an AI-generated match score, strengths, gaps, and improvement suggestions.

## Setup

1. **Unzip this project** and open the folder in VS Code:
   ```bash
   code ai-resume-analyzer
   ```

2. **Install dependencies** (requires Node.js installed):
   ```bash
   npm install
   ```

3. **Add your API key (free)**
   - Rename `.env.example` to `.env`
   - Get a free key from https://aistudio.google.com/app/apikey (sign in with Google, click "Create API Key")
   - Paste it into `.env`:
     ```
     GEMINI_API_KEY=AIzaxxxxxxxxxxxxxxxx
     ```

4. **Run the server**
   ```bash
   npm start
   ```

5. Open **http://localhost:3000** in your browser.

## Project structure

```
ai-resume-analyzer/
├── server.js         # Express backend + Claude API call
├── .env               # Your API key (create from .env.example, not committed)
├── public/
│   ├── index.html     # Upload form UI
│   ├── style.css       # Styling
│   └── script.js       # Frontend logic (upload + fetch results)
└── package.json
```

## Notes

- Only resumes are supported out of the box. To support .docx, add the `mammoth` package and branch the parsing logic in `server.js`.
- Never commit your real `.env` file — it's already in `.gitignore`.
